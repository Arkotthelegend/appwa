import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type CurriculumApplicability, type CurriculumSubject, type Difficulty, type SchoolGrade } from '@prisma/client';
import { Curriculum } from './curriculum';
import { Database } from './database';
import { sharedCatalogCache } from './catalog-cache';
import { currentChapters, currentChaptersSql, catalogLabel, publicPublication } from './learning-catalog';
import { OfflineCursors, sha256 } from './offline-cursors';
import { packSize } from './offline-contracts';
import { activeGrant, freeChapterSql, readableRevision, readableSql } from './entitlements';
import { LearningClock } from './learning-clock';

type AssetMeta = { id: string; bytes: number; checksum: string };
type PackEntry = { revisionId: string; bytes: number; checksum: string; payload: string };
type CatalogRow = { id: string; subjectId: string; subjectName: string;
  schoolGrade: SchoolGrade | null; curriculumSubject: CurriculumSubject | null; applicability: CurriculumApplicability | null;
  topicId: string | null; topicName: string | null;
  count: number; part: number; parts: number };

@Injectable()
export class OfflinePacks {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(OfflineCursors) private readonly cursors: OfflineCursors,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(Curriculum) private readonly curriculum: Curriculum,
  ) {}

  async catalog(owner: string, after?: string, search?: string, difficulty?: Difficulty, pageSize: 20 | 100 = 20) {
    const profile = await this.curriculum.requireProfile(this.db, owner);
    const rows = await this.db.$queryRaw<CatalogRow[]>`
      WITH live AS (
        SELECT t.id AS topic, t."subjectId" AS subject, NOT ${freeChapterSql(Prisma.sql`t`)} AS premium, count(*)::int AS count
        FROM "Question" q JOIN "QuestionRevision" r ON q."publishedRevisionId" = r.id
        JOIN "Topic" t ON r."topicId" = t.id
        JOIN "Subject" s ON s.id = t."subjectId"
        WHERE r.status = 'PUBLISHED' AND NOT q."rankedOnly"
          AND (${currentChaptersSql} OR 'past-question' = ANY(r.tags))
          AND ${this.curriculum.subjectSqlFor(Prisma.sql`s`, profile)}
          AND ${readableSql(owner, Prisma.sql`q`, Prisma.sql`t`)}
          ${difficulty ? Prisma.sql`AND r.difficulty = ${difficulty}::"Difficulty"` : Prisma.empty}
        GROUP BY t.id, t."subjectId"
      ), grouped AS (
        SELECT subject, topic, premium, count FROM live
        UNION ALL SELECT subject, NULL, premium, sum(count)::int FROM live GROUP BY subject, premium
      ), packs AS (
        SELECT (CASE WHEN g.premium THEN 'p' ELSE '' END) || (CASE WHEN g.topic IS NULL THEN 's.' || g.subject ELSE 't.' || g.topic END)
          || '.' || p.part || ${difficulty ? '.' + difficulty : ''} || '.v2' AS id, g.subject AS "subjectId", s.name AS "subjectName",
          s."schoolGrade", s."curriculumSubject", s."applicability",
          g.topic AS "topicId", t.name AS "topicName", least(g.count - p.part * ${packSize}, ${packSize})::int AS count,
          p.part + 1 AS part, ((g.count - 1) / ${packSize})::int + 1 AS parts
        FROM grouped g JOIN "Subject" s ON s.id = g.subject LEFT JOIN "Topic" t ON t.id = g.topic
        CROSS JOIN LATERAL generate_series(0, ((g.count - 1) / ${packSize})::int) AS p(part)
        ${search ? Prisma.sql`WHERE strpos(lower(s.name), lower(${search})) > 0
          OR strpos(lower(t.name), lower(${search})) > 0` : Prisma.empty}
      )
      SELECT * FROM packs ${after ? Prisma.sql`WHERE id > ${after}` : Prisma.empty} ORDER BY id LIMIT ${pageSize + 1}
    `;
    const items = rows.slice(0, pageSize);
    return { items, next: rows.length > pageSize ? items.at(-1)!.id : null };
  }

  async manifest(owner: string, id: string) {
    return this.manifestFor(owner, await this.snapshot(owner, id));
  }

  async changes(owner: string, id: string, token: string) {
    const cursor = await this.cursors.verify(token, owner, 'pack:' + id);
    const snapshot = await this.snapshot(owner, id);
    if (snapshot.version === cursor.value) return { unchanged: true, manifest: null, removedRevisionIds: [] };
    const current = new Set(snapshot.entries.map(({ revisionId }) => revisionId));
    return { unchanged: false, manifest: await this.manifestFor(owner, snapshot),
      removedRevisionIds: (cursor.revisions ?? []).filter((revision) => !current.has(revision)) };
  }

  async content(owner: string, id: string, version: string, requested: string[]) {
    const snapshot = await this.snapshot(owner, id);
    if (id.startsWith('p') && !snapshot.entries.length) {
      throw new ForbiddenException({ code: 'PREMIUM_LOCKED', message: 'This pack requires active account access' });
    }
    if (snapshot.version !== version) {
      throw new ConflictException({ code: 'PACK_CHANGED', message: 'Refresh the pack manifest' });
    }
    const entries = new Map(snapshot.entries.map((entry) => [entry.revisionId, entry]));
    const items = requested.map((revision) => {
      const entry = entries.get(revision);
      if (!entry) throw new NotFoundException('Offline revision is outside this pack');
      return entry;
    });
    return { version, items };
  }

  async asset(owner: string, id: string, assetId: string) {
    const { where, skip } = await this.scope(owner, id);
    const rows = await this.db.questionRevision.findMany({
      where, orderBy: { questionId: 'asc' }, skip, take: packSize,
      select: { imageId: true, explanationImageId: true },
    });
    if (!rows.some((row) => row.imageId === assetId || row.explanationImageId === assetId)) {
      throw new NotFoundException('Offline diagram is outside this pack');
    }
    const cached = sharedCatalogCache.assetBytes.get(assetId);
    if (cached && cached.mime === 'image/webp' && cached.bytes.length <= 262144) return cached.bytes;
    const asset = await this.db.questionAsset.findUnique({ where: { id: assetId }, select: { bytes: true, mime: true } });
    if (!asset || asset.mime !== 'image/webp' || asset.bytes.length > 262144) throw new NotFoundException('Offline diagram unavailable');
    const bytes = Buffer.from(asset.bytes);
    sharedCatalogCache.assetBytes.set(assetId, { bytes, mime: asset.mime });
    return bytes;
  }

  private async scope(owner: string, id: string) {
    const [kind, entity, part, difficulty] = id.slice(0, -3).split('.') as [string, string, string, Difficulty | undefined];
    const premium = kind.startsWith('p');
    const subjectSelect = { id: true, name: true, schoolGrade: true, curriculumSubject: true, applicability: true } as const;
    const topic = kind.endsWith('t') ? await this.db.topic.findUnique({
      where: { id: entity }, select: { ...catalogLabel, subject: { select: subjectSelect } },
    }) : null;
    const subject = kind.endsWith('s') ? await this.db.subject.findUnique({ where: { id: entity }, select: subjectSelect }) : topic?.subject;
    if (!subject) throw new NotFoundException('Offline pack not found');
    await this.curriculum.assertSubjectEligible(this.db, owner, subject.id);
    const where = { ...publicPublication, AND: [{ OR: [currentChapters, { tags: { has: 'past-question' } }] }, premium ? { OR: [{ topic: { chapterNumber: null } }, { topic: { chapterNumber: { gt: 1 } } }] } : { topic: { chapterNumber: 1 } },
        await readableRevision(this.db, owner)],
      topic: { subjectId: subject.id }, ...(topic && { topicId: topic.id }), ...(difficulty && { difficulty }) } satisfies Prisma.QuestionRevisionWhereInput;
    return { where, subject, topic: topic ? { id: topic.id, name: topic.name } : null, skip: Number(part) * packSize };
  }

  private async snapshot(owner: string, id: string) {
    const { where, skip, subject, topic } = await this.scope(owner, id);
    const revisions = await this.db.questionRevision.findMany({
      where, skip, take: packSize, orderBy: { questionId: 'asc' },
      select: {
        id: true, questionId: true, prompt: true, explanation: true, type: true, tags: true, difficulty: true, updatedAt: true,
        topic: { select: { ...catalogLabel, chapterNumber: true } },
        question: { select: { premiumPackCode: true } },
        image: { select: { id: true, alt: true } },
        explanationImage: { select: { id: true, alt: true } },
        options: { orderBy: { position: 'asc' }, select: { id: true, text: true, isCorrect: true } },
      },
    });
    const assetIds = [...new Set(revisions.flatMap((r) => [r.image?.id, r.explanationImage?.id]).filter((id) => id !== undefined))];
    const metadata = new Map<string, AssetMeta>();
    const missingAssetIds: string[] = [];
    for (const assetId of assetIds) {
      const hit = sharedCatalogCache.assetMeta.get(assetId);
      if (hit) metadata.set(assetId, hit);
      else missingAssetIds.push(assetId);
    }
    if (missingAssetIds.length) {
      const fetched = await this.db.$queryRaw<AssetMeta[]>`
        SELECT id, octet_length(bytes) AS bytes, encode(sha256(bytes), 'hex') AS checksum
        FROM "QuestionAsset" WHERE id IN (${Prisma.join(missingAssetIds.map((id) => Prisma.sql`${id}::uuid`))}) ORDER BY id
      `;
      for (const row of fetched) {
        sharedCatalogCache.assetMeta.set(row.id, row);
        metadata.set(row.id, row);
      }
    }
    const assets = assetIds.map((id) => metadata.get(id)).filter((a): a is AssetMeta => a !== undefined).sort((a, b) => a.id.localeCompare(b.id));
    const image = (ref: { id: string; alt: string } | null) => ref ? { ...ref, ...metadata.get(ref.id)! } : null;
    const entries: PackEntry[] = revisions.map(({ updatedAt: _updatedAt, question: _question, tags, ...revision }) => {
      const payload = JSON.stringify({ ...revision,
        practiceTags: tags.filter((tag) => tag === 'fill-blank' || tag === 'past-question' || tag.startsWith('subsection:')),
        ...(id.startsWith('p') && { isPremium: true }),
        image: image(revision.image), explanationImage: image(revision.explanationImage) });
      return { revisionId: revision.id, bytes: Buffer.byteLength(payload), checksum: sha256(payload), payload };
    });
    const checksum = sha256(entries.map(({ revisionId, checksum }) => revisionId + ':' + checksum).join('\n'));
    const version = sha256(JSON.stringify([id, { id: subject.id, name: subject.name }, topic, checksum]));
    return { id, subject, topic, assets, entries, checksum, version,
      premiumCodes: revisions.map((row) => row.question.premiumPackCode),
      updatedAt: revisions.reduce<Date | null>((newest, r) => !newest || r.updatedAt > newest ? r.updatedAt : newest, null),
      difficulties: [...new Set(revisions.map((r) => r.difficulty))].sort(),
    };
  }

  private async manifestFor(owner: string, snapshot: Awaited<ReturnType<OfflinePacks['snapshot']>>) {
    const { entries, assets, premiumCodes, ...metadata } = snapshot;
    let authorization;
    if (metadata.id.startsWith('p')) {
      const now = await this.clock.now(this.db);
      const grants = await this.db.userEntitlement.findMany({ where: { userId: owner, ...activeGrant(now) },
        select: { scope: true, scopeKey: true, expiresAt: true } });
      const cap = now.getTime() + 86_400_000;
      const expiresAt = Math.min(cap, ...premiumCodes.map((code) => Math.max(0, ...grants
        .filter((grant) => grant.scope === 'ALL' || (grant.scope === 'SUBJECT' && grant.scopeKey === metadata.subject.id) ||
          (grant.scope === 'PACK' && grant.scopeKey === code))
        .map((grant) => grant.expiresAt?.getTime() ?? cap))));
      if (!entries.length || expiresAt <= now.getTime()) {
        throw new ForbiddenException({ code: 'PREMIUM_LOCKED', message: 'This pack requires active account access' });
      }
      authorization = { issuedAtMs: now.getTime(), validForMs: expiresAt - now.getTime(), token: await this.cursors.sign({
        owner, scope: 'offline-premium', value: metadata.subject.id, revisions: entries.map((entry) => entry.revisionId),
        issuedAt: now.getTime(), expiresAt,
      }) };
    }
    return { ...metadata, assets, authorization, count: entries.length,
      bytes: entries.reduce((sum, row) => sum + row.bytes, 0) + assets.reduce((sum, row) => sum + row.bytes, 0),
      items: entries.map(({ payload: _payload, ...row }) => row),
      cursor: await this.cursors.sign({ owner, scope: 'pack:' + metadata.id, value: metadata.version,
        revisions: entries.map(({ revisionId }) => revisionId) }),
    };
  }
}
