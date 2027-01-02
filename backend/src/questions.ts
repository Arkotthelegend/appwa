import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ExplanationStatus, Prisma } from '@prisma/client';
import { audit } from './audit';
import { codesFor, requireCode, staffAccessFor } from './auth';
import { read } from './contracts';
import { Database } from './database';
import { invalidateCatalogCache } from './catalog-cache';
import { ALL_CURRICULUM_SUBJECTS, allowedApplicabilities, SCHOOL_GRADES } from './curriculum';
import { effectiveType, FILL_BLANK_TAG } from './github-import-content';
import { canApproveQuestion, canPublishQuestion, canSelfApprove, permissions as p, rankedBankAccess } from './permissions';
import type { z } from 'zod';
import type { classification as classificationInput } from './payment-contracts';
import { readableSql } from './entitlements';
import {
  questionInput, type BulkCreateInput, type BulkDuplicateInput, type QuestionAction, type QuestionInput, type QuestionPatch,
  type QuestionQuery,
} from './workflow-contracts';

const normalizePrompt = (value: string) => value.normalize().trim().replace(/\s+/gu, ' ').toLowerCase();
const promptDedupKey = (topicId: string, type: Prisma.QuestionRevisionCreateInput['type'] | 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE', tags: string[] | undefined, prompt: string) =>
  JSON.stringify([topicId, effectiveType({ type: type ?? 'SINGLE_CHOICE', tags }), normalizePrompt(prompt)]);

const asset = { select: { id: true, alt: true, mime: true } } as const;
export const activeAssignmentStates: ExplanationStatus[] = ['ASSIGNED', 'CHANGES_REQUESTED', 'SUBMITTED'];
export const revisionDetails = {
  options: { orderBy: { position: 'asc' } },
  question: { select: {
    topicId: true, creatorId: true, publishedRevisionId: true, rankedOnly: true, isPremium: true, premiumPackCode: true,
    assignments: { where: { status: { in: activeAssignmentStates } }, select: { id: true } },
  } },
  image: asset, explanationImage: asset,
} satisfies Prisma.QuestionRevisionInclude;

export type Revision = Prisma.QuestionRevisionGetPayload<{ include: typeof revisionDetails }>;

const row = {
  id: true, status: true, prompt: true, number: true, updatedAt: true, version: true, type: true, difficulty: true, tags: true,
} satisfies Prisma.QuestionRevisionSelect;

function writeContent(input: QuestionInput) {
  const { options, changeSummary, ...fields } = input;
  return {
    ...fields, changeSummary: changeSummary ?? '',
    options: { create: options.map((choice, position) => ({ ...choice, position })) },
  };
}

export function editable(codes: string[], creatorId: string | null, actorId: string) {
  return codes.includes(p.editAny) || (creatorId === actorId && codes.includes(p.editOwn));
}

function independentReviewer(revision: Pick<Revision, 'authorId' | 'editorId' | 'explanationAuthorId'>, actorId: string) {
  return ![revision.authorId, revision.editorId, revision.explanationAuthorId].includes(actorId);
}

@Injectable()
export class Questions {
  constructor(@Inject(Database) private readonly db: Database) {}

  classify(questionId: string, actor: string, classification: z.infer<typeof classificationInput>) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.publish);
      const row = await tx.question.findUnique({ where: { id: questionId },
        select: { rankedOnly: true, isPremium: true, premiumPackCode: true,
          revisions: { where: { publishedAt: { not: null } }, take: 1, select: { id: true } } } });
      if (!row) throw new NotFoundException('Question not found');
      if (row.rankedOnly) throw new ConflictException('Ranked questions use a separate bank');
      if (row.isPremium === classification.isPremium && row.premiumPackCode === classification.premiumPackCode) return classification;
      if (row.revisions.length) throw new ConflictException('Set the access scope before first publication');
      await tx.question.update({ where: { id: questionId }, data: classification });
      await audit(tx, actor, 'question.access.classify', 'question', questionId, classification);
      return classification;
    }).then((result) => {
      invalidateCatalogCache();
      return result;
    });
  }

  async accessCatalog(userId: string) {
    return this.db.$queryRaw<{ id: string; name: string; lockedCount: number; availableCount: number }[]>`
      SELECT s.id, s.name,
        count(*) FILTER (WHERE NOT ${readableSql(userId, Prisma.sql`q`, Prisma.sql`t`)})::int AS "lockedCount",
        count(*) FILTER (WHERE ${readableSql(userId, Prisma.sql`q`, Prisma.sql`t`)})::int AS "availableCount"
      FROM "Question" q JOIN "QuestionRevision" r ON r.id = q."publishedRevisionId"
      JOIN "Topic" t ON t.id = r."topicId" JOIN "Subject" s ON s.id = t."subjectId"
      WHERE NOT q."rankedOnly" AND r.status = 'PUBLISHED'
      GROUP BY s.id, s.name ORDER BY s.name
    `;
  }

  async catalog(actorId?: string) {
    const showRanked = actorId ? rankedBankAccess(await codesFor(this.db, actorId)) : false;
    type EffectiveType = 'SINGLE_CHOICE' | 'FILL_BLANK' | 'TRUE_FALSE' | 'MULTIPLE_CHOICE';
    const [subjects, counts, topicStats] = await Promise.all([
      this.db.subject.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: { topics: { orderBy: [{ chapterNumber: 'asc' }, { name: 'asc' }] } },
      }),
      this.db.$queryRaw<{ subjectId: string; publishedPublicCount: number; publishedRankedCount: number }[]>`
        SELECT t."subjectId",
          count(*) FILTER (WHERE NOT q."rankedOnly")::int AS "publishedPublicCount",
          count(*) FILTER (WHERE q."rankedOnly")::int AS "publishedRankedCount"
        FROM "Question" q
        JOIN "QuestionRevision" r ON r.id = q."publishedRevisionId"
        JOIN "Topic" t ON t.id = r."topicId"
        WHERE r.status = 'PUBLISHED'
        GROUP BY t."subjectId"
      `,
      this.db.$queryRaw<{ topicId: string; effectiveType: EffectiveType; count: number; subsections: string[] }[]>`
        SELECT
          r."topicId",
          CASE
            WHEN r.type = 'SINGLE_CHOICE' AND ${FILL_BLANK_TAG} = ANY(r.tags) THEN 'FILL_BLANK'
            ELSE r.type::text
          END AS "effectiveType",
          count(DISTINCT q.id)::int AS count,
          COALESCE(
            array_agg(DISTINCT substring(t FROM 12)) FILTER (WHERE t LIKE 'subsection:%' AND length(btrim(substring(t FROM 12))) > 0),
            ARRAY[]::text[]
          ) AS subsections
        FROM "Question" q
        JOIN "QuestionRevision" r ON r.id = q."headRevisionId"
        LEFT JOIN LATERAL unnest(r.tags) AS t ON true
        WHERE r.status <> 'ARCHIVED'
          AND (${showRanked} OR NOT q."rankedOnly")
        GROUP BY r."topicId", "effectiveType"
      `,
    ]);
    const sortNatural = (values: Iterable<string>) => [...values].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const byTopic = new Map<string, {
      questionCount: number;
      typeCounts: Record<EffectiveType, number>;
      subsections: Set<string>;
      subsectionsByType: Record<EffectiveType, Set<string>>;
    }>();
    for (const stat of topicStats) {
      let entry = byTopic.get(stat.topicId);
      if (!entry) {
        entry = {
          questionCount: 0,
          typeCounts: { SINGLE_CHOICE: 0, FILL_BLANK: 0, TRUE_FALSE: 0, MULTIPLE_CHOICE: 0 },
          subsections: new Set<string>(),
          subsectionsByType: {
            SINGLE_CHOICE: new Set<string>(),
            FILL_BLANK: new Set<string>(),
            TRUE_FALSE: new Set<string>(),
            MULTIPLE_CHOICE: new Set<string>(),
          },
        };
        byTopic.set(stat.topicId, entry);
      }
      entry.questionCount += stat.count;
      entry.typeCounts[stat.effectiveType] = (entry.typeCounts[stat.effectiveType] ?? 0) + stat.count;
      for (const sub of stat.subsections ?? []) {
        entry.subsections.add(sub);
        entry.subsectionsByType[stat.effectiveType]?.add(sub);
      }
    }
    const bySubject = new Map(counts.map((row) => [row.subjectId, row]));
    return subjects.map((subject) => ({
      ...subject,
      topics: subject.topics.map((topic) => {
        const entry = byTopic.get(topic.id);
        return {
          ...topic,
          questionCount: entry?.questionCount ?? 0,
          typeCounts: entry?.typeCounts ?? { SINGLE_CHOICE: 0, FILL_BLANK: 0, TRUE_FALSE: 0, MULTIPLE_CHOICE: 0 },
          subsections: entry ? sortNatural(entry.subsections) : [],
          subsectionsByType: entry ? {
            SINGLE_CHOICE: sortNatural(entry.subsectionsByType.SINGLE_CHOICE),
            FILL_BLANK: sortNatural(entry.subsectionsByType.FILL_BLANK),
            TRUE_FALSE: sortNatural(entry.subsectionsByType.TRUE_FALSE),
            MULTIPLE_CHOICE: sortNatural(entry.subsectionsByType.MULTIPLE_CHOICE),
          } : { SINGLE_CHOICE: [], FILL_BLANK: [], TRUE_FALSE: [], MULTIPLE_CHOICE: [] },
        };
      }),
      publishedPublicCount: bySubject.get(subject.id)?.publishedPublicCount ?? 0,
      publishedRankedCount: bySubject.get(subject.id)?.publishedRankedCount ?? 0,
    }));
  }

  async catalogSummary() {
    const subjects = await this.db.subject.findMany({
      select: { id: true, name: true, schoolGrade: true, curriculumSubject: true, applicability: true },
    });
    const mapped = new Set<string>();
    const unmappedSubjects: { id: string; name: string }[] = [];
    for (const s of subjects) {
      if (s.schoolGrade && s.curriculumSubject) {
        mapped.add(`${s.schoolGrade}:${s.curriculumSubject}`);
      } else {
        unmappedSubjects.push({ id: s.id, name: s.name });
      }
    }
    const missingSlots: { schoolGrade: string; curriculumSubject: string }[] = [];
    for (const grade of SCHOOL_GRADES) {
      for (const subject of ALL_CURRICULUM_SUBJECTS) {
        if (!mapped.has(`${grade}:${subject}`)) {
          missingSlots.push({ schoolGrade: grade, curriculumSubject: subject });
        }
      }
    }
    return {
      totalSubjects: subjects.length,
      mappedCount: subjects.length - unmappedSubjects.length,
      unmappedCount: unmappedSubjects.length,
      unmappedSubjects,
      missingSlots,
    };
  }

  async list(query: QuestionQuery, actorId: string) {
    const { after, q, status, type, difficulty, topicId, subjectId, tag, subsection, readiness, schoolGrade, curriculumSubject, combination, bank } = query;
    const { permissions: codes, superadmin } = await staffAccessFor(this.db, actorId);
    const showRanked = rankedBankAccess(codes);
    const rankedFilter = !showRanked ? { rankedOnly: false }
      : bank === 'RANKED' ? { rankedOnly: true }
      : bank === 'PUBLIC' ? { rankedOnly: false }
      : {};
    const curriculumFilter: Prisma.SubjectWhereInput = {
      ...(schoolGrade ? { schoolGrade } : {}),
      ...(curriculumSubject ? { curriculumSubject } : {}),
      ...(combination ? { applicability: { in: allowedApplicabilities(combination) } } : {}),
    };
    const hasCurriculumFilter = Boolean(schoolGrade || curriculumSubject || combination);
    const headAnd: Prisma.QuestionRevisionWhereInput[] = [];
    if (type === 'FILL_BLANK') {
      headAnd.push({ type: 'SINGLE_CHOICE', tags: { has: FILL_BLANK_TAG } });
    } else if (type === 'SINGLE_CHOICE') {
      headAnd.push({ type: 'SINGLE_CHOICE', NOT: { tags: { has: FILL_BLANK_TAG } } });
    } else if (type) {
      headAnd.push({ type });
    }
    if (subsection) headAnd.push({ tags: { has: 'subsection:' + subsection } });
    if (tag) headAnd.push({ tags: { has: tag } });
    if (q) headAnd.push({ OR: [{ prompt: { contains: q, mode: 'insensitive' } }, { tags: { has: q } }] });
    const activeAssignment = { status: { in: activeAssignmentStates } };
    const rows = await this.db.question.findMany({
      orderBy: { id: 'asc' }, take: 51,
      where: {
        ...rankedFilter,
        ...(after ? { id: { gt: after } } : {}),
        ...(readiness && { assignments: readiness === 'assigned' ? { some: activeAssignment } : { none: activeAssignment } }),
        headRevision: { is: {
          status, difficulty, topicId,
          ...(readiness === 'needs_explanation' && { explanation: '' }),
          ...((subjectId || hasCurriculumFilter) ? { topic: { ...(subjectId ? { subjectId } : {}), ...(hasCurriculumFilter ? { subject: curriculumFilter } : {}) } } : {}),
          ...(headAnd.length ? { AND: headAnd } : {}),
        } },
      },
      select: { id: true, topicId: true, creatorId: true,
        assignments: { where: activeAssignment, select: { workingRevisionId: true }, take: 1 },
        headRevision: { select: { ...row, authorId: true, editorId: true,
          explanationAuthorId: true, approvedAt: true, reviewerId: true } },
      },
    });
    const items = rows.slice(0, 50).flatMap(({ id, topicId, creatorId, assignments, headRevision }) => {
      if (!headRevision) return [];
      const { authorId, editorId, explanationAuthorId, approvedAt, reviewerId, ...fields } = headRevision;
      const submissionBlocker = fields.status === 'DRAFT' ? (assignments.length ? 'assigned' : null) : null;
      const currentAssignment = !assignments.length || assignments[0]?.workingRevisionId === fields.id;
      const reviewAction = currentAssignment && fields.status === 'IN_REVIEW' &&
        canApproveQuestion(codes, creatorId, actorId) &&
        (canSelfApprove(codes, superadmin) || independentReviewer({ authorId, editorId, explanationAuthorId }, actorId)) ? 'approve'
        : currentAssignment && fields.status === 'APPROVED' &&
          canPublishQuestion(codes, creatorId, actorId) && approvedAt && reviewerId ? 'publish'
          : null;
      return [{ ...fields, questionId: id, topicId, creatorId, submissionBlocker, reviewAction }];
    });
    return { items, next: rows.length > 50 ? items.at(-1)?.questionId ?? null : null };
  }

  async duplicates(prompt: string, actorId: string, questionId?: string) {
    const showRanked = rankedBankAccess(await codesFor(this.db, actorId));
    return this.db.question.findMany({
      where: { ...(questionId ? { id: { not: questionId } } : {}),
        ...(!showRanked && { rankedOnly: false }),
        headRevision: { prompt: { equals: prompt, mode: 'insensitive' }, status: { not: 'ARCHIVED' } } },
      take: 10, orderBy: { id: 'asc' }, select: { id: true },
    });
  }

  async bulkDuplicates(input: BulkDuplicateInput, actorId: string) {
    const codes = await codesFor(this.db, actorId);
    if (input.rankedOnly) this.requireBank(codes);
    const existing = await this.db.question.findMany({
      where: {
        topicId: input.topicId,
        rankedOnly: input.rankedOnly,
        headRevision: { is: { status: { not: 'ARCHIVED' } } },
      },
      select: { id: true, headRevision: { select: { prompt: true, type: true, tags: true } } },
    });
    const byKey = new Map<string, string>();
    for (const q of existing) {
      if (!q.headRevision) continue;
      const key = JSON.stringify([effectiveType(q.headRevision), normalizePrompt(q.headRevision.prompt)]);
      if (!byKey.has(key)) byKey.set(key, q.id);
    }
    const matches: { index: number; existingQuestionId: string }[] = [];
    for (const [index, item] of input.items.entries()) {
      const key = JSON.stringify([item.effectiveType, normalizePrompt(item.prompt)]);
      const existingQuestionId = byKey.get(key);
      if (existingQuestionId) matches.push({ index, existingQuestionId });
    }
    return { matches };
  }

  async get(questionId: string, actorId: string) {
    const latest = await this.head(this.db, questionId);
    if (latest.question.rankedOnly) this.requireBank(await codesFor(this.db, actorId));
    return this.withReturnFeedback(this.db, latest);
  }

  async history(questionId: string, actorId: string, before?: string) {
    await this.get(questionId, actorId);
    const cursor = before ? await this.db.questionRevision.findFirst({
      where: { id: before, questionId }, select: { number: true },
    }) : null;
    if (before && !cursor) throw new NotFoundException('Revision not found');
    const results = await this.db.questionRevision.findMany({
      where: { questionId, ...(cursor ? { number: { lt: cursor.number } } : {}) },
      orderBy: { number: 'desc' }, take: 31,
      select: {
        ...row, changeSummary: true, createdAt: true, authorId: true, editorId: true,
        explanationAuthorId: true, reviewerId: true, publisherId: true, approvedAt: true, publishedAt: true,
      },
    });
    const items = results.slice(0, 30);
    return { items, next: results.length > 30 ? items.at(-1)?.id ?? null : null };
  }

  async revision(questionId: string, revisionId: string, actorId: string) {
    const result = await this.db.questionRevision.findFirst({
      where: { id: revisionId, questionId },
      include: { ...revisionDetails, decisions: { orderBy: { createdAt: 'asc' } } },
    });
    if (!result) throw new NotFoundException('Revision not found');
    if (result.question.rankedOnly) this.requireBank(await codesFor(this.db, actorId));
    return result;
  }

  create(input: QuestionInput, actorId: string, rankedOnly = false) {
    return this.db.serializable(async (tx) => {
      const codes = await codesFor(tx, actorId);
      requireCode(codes, p.create);
      if (rankedOnly) requireCode(codes, p.competition);
      await this.validateAttachments(tx, input, actorId);
      await this.assertTopic(tx, input.topicId);
      const questionId = await this.createDraftIn(tx, input, actorId, rankedOnly);
      return this.head(tx, questionId);
    }).then((result) => {
      invalidateCatalogCache();
      return result;
    });
  }

  bulkCreate(input: BulkCreateInput, actorId: string) {
    return this.db.serializable(async (tx) => {
      const { permissions: codes, superadmin } = await staffAccessFor(tx, actorId);
      requireCode(codes, p.create);
      if (input.rankedOnly) requireCode(codes, p.competition);
      if (input.mode === 'SUBMIT_REVIEW' || input.mode === 'PUBLISH') {
        if (!codes.includes(p.editAny) && !codes.includes(p.editOwn)) {
          throw new ForbiddenException('Editing permission required');
        }
      }
      if (input.mode === 'PUBLISH') {
        if (!canApproveQuestion(codes, actorId, actorId) ||
            !canPublishQuestion(codes, actorId, actorId) ||
            !canSelfApprove(codes, superadmin)) {
          throw new ForbiddenException('Permission required');
        }
      }

      const uniqueTopicIds = [...new Set(input.items.map((item) => item.topicId))];
      const topics = await tx.topic.findMany({ where: { id: { in: uniqueTopicIds } }, select: { id: true } });
      if (topics.length !== uniqueTopicIds.length) {
        throw new BadRequestException('Choose a valid topic');
      }

      const assetIds = [...new Set(input.items.flatMap((item) => [item.imageId, item.explanationImageId])
        .filter((value): value is string => Boolean(value)))];
      if (assetIds.length && await tx.questionAsset.count({ where: { id: { in: assetIds }, ownerId: actorId } }) !== assetIds.length) {
        throw new BadRequestException('Choose an image uploaded by this account');
      }

      const skipped: { index: number; reason: 'already_exists' | 'duplicate_in_batch'; existingQuestionId?: string }[] = [];
      let toCreate: { index: number; item: QuestionInput }[] = [];

      if (input.skipDuplicates) {
        const existing = await tx.question.findMany({
          where: {
            topicId: { in: uniqueTopicIds },
            rankedOnly: input.rankedOnly,
            headRevision: { is: { status: { not: 'ARCHIVED' } } },
          },
          select: { id: true, topicId: true, headRevision: { select: { prompt: true, type: true, tags: true } } },
        });
        const existingKeys = new Map<string, string>();
        for (const q of existing) {
          if (!q.headRevision) continue;
          const key = promptDedupKey(q.topicId, q.headRevision.type, q.headRevision.tags, q.headRevision.prompt);
          if (!existingKeys.has(key)) existingKeys.set(key, q.id);
        }
        const seenInBatch = new Set<string>();
        for (const [index, item] of input.items.entries()) {
          const key = promptDedupKey(item.topicId, item.type, item.tags, item.prompt);
          const existingQuestionId = existingKeys.get(key);
          if (existingQuestionId) {
            skipped.push({ index, reason: 'already_exists', existingQuestionId });
          } else if (seenInBatch.has(key)) {
            skipped.push({ index, reason: 'duplicate_in_batch' });
          } else {
            seenInBatch.add(key);
            toCreate.push({ index, item });
          }
        }
      } else {
        toCreate = input.items.map((item, index) => ({ index, item }));
      }

      if (input.mode === 'PUBLISH' && toCreate.length > 0) {
        const prompts = toCreate.map(({ item }) => item.prompt);
        const oppositeBank = !input.rankedOnly;
        const duplicate = await tx.$queryRaw<{ id: string }[]>`
          SELECT r.id FROM "QuestionRevision" r JOIN "Question" q ON q.id = r."questionId"
          WHERE q."rankedOnly" = ${oppositeBank} AND r."publishedAt" IS NOT NULL
            AND lower(regexp_replace(trim(r.prompt), '[[:space:]]+', ' ', 'g')) IN (
              SELECT lower(regexp_replace(trim(p), '[[:space:]]+', ' ', 'g')) FROM unnest(${prompts}::text[]) AS p
            )
          LIMIT 1
        `;
        if (duplicate.length) throw new ConflictException('A historically published question in the other bank has the same prompt');
      }

      const now = new Date();
      const created: { index: number; questionId: string; revisionId: string; status: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' }[] = [];
      const reviewDecisions: Prisma.ReviewDecisionCreateManyInput[] = [];
      const auditRows: Prisma.AdminAuditLogCreateManyInput[] = [];

      for (const { index, item } of toCreate) {
        const question = await tx.question.create({
          data: { topicId: item.topicId, creatorId: actorId, rankedOnly: input.rankedOnly },
        });
        const status = input.mode === 'DRAFT' ? 'DRAFT' : input.mode === 'SUBMIT_REVIEW' ? 'IN_REVIEW' : 'PUBLISHED';
        const version = input.mode === 'DRAFT' ? 1 : input.mode === 'SUBMIT_REVIEW' ? 2 : 3;
        const revision = await tx.questionRevision.create({
          data: {
            ...writeContent({ ...item, changeSummary: item.changeSummary ?? 'မေးခွန်းအသစ် ဖန်တီးသည်။' }),
            questionId: question.id,
            number: 1,
            status,
            version,
            authorId: actorId,
            editorId: actorId,
            explanationAuthorId: item.explanation || item.explanationImageId ? actorId : null,
            ...(input.mode === 'PUBLISH' && {
              approvedAt: now,
              reviewerId: actorId,
              publisherId: actorId,
              publishedAt: now,
            }),
          },
        });
        await tx.question.update({
          where: { id: question.id },
          data: {
            headRevisionId: revision.id,
            ...(input.mode === 'PUBLISH' && { publishedRevisionId: revision.id }),
          },
        });

        auditRows.push({
          actorId,
          action: 'question.create',
          entity: 'question',
          entityId: question.id,
          data: { revisionId: revision.id, rankedOnly: input.rankedOnly, bulk: true },
        });
        if (input.mode === 'SUBMIT_REVIEW') {
          reviewDecisions.push({ revisionId: revision.id, actorId, action: 'SUBMITTED', note: '' });
          auditRows.push({
            actorId, action: 'question.submit', entity: 'question', entityId: question.id,
            data: { revisionId: revision.id, bulk: true },
          });
        } else if (input.mode === 'PUBLISH') {
          reviewDecisions.push(
            { revisionId: revision.id, actorId, action: 'SUBMITTED', note: '' },
            { revisionId: revision.id, actorId, action: 'APPROVED', note: '' },
          );
          auditRows.push(
            {
              actorId, action: 'question.submit', entity: 'question', entityId: question.id,
              data: { revisionId: revision.id, bulk: true },
            },
            {
              actorId, action: 'question.approve', entity: 'question', entityId: question.id,
              data: { revisionId: revision.id, selfApproval: true, bulk: true },
            },
            {
              actorId, action: 'question.publish', entity: 'question', entityId: question.id,
              data: { revisionId: revision.id, bulk: true },
            },
          );
        }

        created.push({ index, questionId: question.id, revisionId: revision.id, status });
      }

      if (reviewDecisions.length) await tx.reviewDecision.createMany({ data: reviewDecisions });
      if (auditRows.length) await tx.adminAuditLog.createMany({ data: auditRows });

      return { created, skipped, createdCount: created.length, skippedCount: skipped.length };
    }).then((result) => {
      if (result.createdCount > 0) invalidateCatalogCache();
      return result;
    });
  }

  importRanked(inputs: QuestionInput[], actorId: string) {
    return this.db.serializable(async (tx) => {
      const codes = await codesFor(tx, actorId);
      requireCode(codes, p.create);
      requireCode(codes, p.competition);
      let created = 0;
      for (const input of inputs) {
        const exists = await tx.question.findFirst({ where: { rankedOnly: true, topicId: input.topicId,
          headRevision: { prompt: { equals: input.prompt, mode: 'insensitive' } } }, select: { id: true } });
        if (exists) continue;
        await this.validateAttachments(tx, input, actorId);
        await this.assertTopic(tx, input.topicId);
        await this.createDraftIn(tx, input, actorId, true);
        created++;
      }
      return { created, skipped: inputs.length - created };
    }, true);
  }

  // The caller checks permissions, topic and attachment ownership within the transaction.
  async createDraftIn(tx: Prisma.TransactionClient, input: QuestionInput, actorId: string, rankedOnly = false) {
    const question = await tx.question.create({ data: { topicId: input.topicId, creatorId: actorId, rankedOnly } });
    const revision = await tx.questionRevision.create({
      data: {
        ...writeContent({ ...input, changeSummary: input.changeSummary ?? 'မေးခွန်းအသစ် ဖန်တီးသည်။' }),
        questionId: question.id, number: 1, authorId: actorId, editorId: actorId,
        explanationAuthorId: input.explanation || input.explanationImageId ? actorId : null,
      },
    });
    await tx.question.update({ where: { id: question.id }, data: { headRevisionId: revision.id } });
    await audit(tx, actorId, 'question.create', 'question', question.id, { revisionId: revision.id, rankedOnly });
    return question.id;
  }

  save(questionId: string, patch: QuestionPatch, actorId: string) {
    const { version, ...fields } = patch;
    return this.db.serializable(async (tx) => {
      const latest = await this.head(tx, questionId, version);
      await this.assertEditor(tx, latest, actorId);
      await this.assertNoAssignment(tx, questionId);
      if (!['DRAFT', 'CHANGES_REQUESTED'].includes(latest.status)) {
        throw new ConflictException('Open a draft before changing this revision');
      }
      const input = read(questionInput, { ...this.content(latest), ...fields });
      await this.assertTopic(tx, input.topicId);
      await this.validateAttachments(tx, input, actorId, latest);
      return this.snapshot(tx, latest, input, actorId, 'question.edit');
    });
  }

  transition(questionId: string, version: number, action: QuestionAction, actorId: string, note?: string) {
    return this.db.serializable(async (tx) => {
      const latest = await this.head(tx, questionId, version);
      return this.withReturnFeedback(tx, await this.transitionIn(tx, latest, action, actorId, note));
    }).then((result) => {
      invalidateCatalogCache();
      return result;
    });
  }

  batchTransition(items: { questionId: string; version: number }[],
    action: 'submit' | 'approve' | 'approve-publish' | 'publish', actorId: string) {
    return this.db.serializable(async (tx) => {
      const staff = await staffAccessFor(tx, actorId);
      const { permissions: codes, superadmin } = staff;
      if (action === 'approve-publish') {
        if (!((codes.includes(p.review) && codes.includes(p.publish)) || codes.includes(p.publishOwn))) {
          throw new ForbiddenException('Permission required');
        }
      } else if (action === 'approve') {
        if (!codes.includes(p.review) && !codes.includes(p.publishOwn)) {
          throw new ForbiddenException('Permission required');
        }
      } else if (action === 'publish') {
        if (!codes.includes(p.publish) && !codes.includes(p.publishOwn)) {
          throw new ForbiddenException('Permission required');
        }
      }

      const sorted = [...items].sort((a, b) => a.questionId.localeCompare(b.questionId));
      const questionIds = sorted.map((item) => item.questionId);
      const rows = await tx.question.findMany({
        where: { id: { in: questionIds } },
        select: {
          id: true, creatorId: true, rankedOnly: true, publishedRevisionId: true,
          headRevision: {
            select: {
              id: true, questionId: true, version: true, status: true, prompt: true, explanation: true,
              authorId: true, editorId: true, explanationAuthorId: true, approvedAt: true, reviewerId: true,
            },
          },
          assignments: {
            where: { status: { in: activeAssignmentStates } },
            select: { id: true, workingRevisionId: true },
            take: 1,
          },
        },
      });
      const byId = new Map(rows.map((item) => [item.id, item]));
      const expectedStatus = action === 'submit' ? 'DRAFT' : action === 'publish' ? 'APPROVED' : 'IN_REVIEW';

      const validated: {
        questionId: string;
        revisionId: string;
        rankedOnly: boolean;
        prompt: string;
        previousPublishedRevisionId: string | null;
        assignmentId?: string;
        selfApproval: boolean;
      }[] = [];

      for (const item of sorted) {
        const question = byId.get(item.questionId);
        const latest = question?.headRevision;
        if (!question || !latest) throw new NotFoundException('Question not found');
        if (latest.version !== item.version) {
          throw new ConflictException('This question changed. Reopen it before editing.');
        }
        if (question.rankedOnly) this.requireBank(codes);
        const assignment = question.assignments[0];

        if (action === 'submit') {
          if (!editable(codes, question.creatorId, actorId)) throw new ForbiddenException('Editing permission required');
          if (assignment) throw new ConflictException('This draft is assigned to an explanation writer');
          if (latest.status !== expectedStatus) throw new ConflictException('This action is unavailable for the current revision');
        } else {
          if (action === 'approve' && !canApproveQuestion(codes, question.creatorId, actorId)) {
            throw new ForbiddenException('Permission required');
          }
          if (action === 'publish' && !canPublishQuestion(codes, question.creatorId, actorId)) {
            throw new ForbiddenException('Permission required');
          }
          if (action === 'approve-publish' && (!canApproveQuestion(codes, question.creatorId, actorId) ||
            !canPublishQuestion(codes, question.creatorId, actorId))) {
            throw new ForbiddenException('Permission required');
          }
          if (latest.status !== expectedStatus) throw new ConflictException('This action is unavailable for the current revision');
          if (assignment && assignment.workingRevisionId !== latest.id) throw new ConflictException('The assignment is stale');
        }

        const selfApproval = (action === 'approve' || action === 'approve-publish') && !independentReviewer(latest, actorId);
        if (selfApproval && !canSelfApprove(codes, superadmin)) {
          throw new ForbiddenException('A different reviewer must approve this revision');
        }
        if (action === 'publish' && (!latest.approvedAt || !latest.reviewerId)) {
          throw new ConflictException('Approve this revision before publishing');
        }

        validated.push({
          questionId: question.id,
          revisionId: latest.id,
          rankedOnly: question.rankedOnly,
          prompt: latest.prompt,
          previousPublishedRevisionId: question.publishedRevisionId,
          assignmentId: assignment?.id,
          selfApproval,
        });
      }

      if (action === 'publish' || action === 'approve-publish') {
        const normalizePrompt = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
        const publicPrompts = validated.filter((v) => !v.rankedOnly).map((v) => v.prompt);
        const rankedPrompts = validated.filter((v) => v.rankedOnly).map((v) => v.prompt);
        if (publicPrompts.length && rankedPrompts.length) {
          const rankedNormalized = new Set(rankedPrompts.map(normalizePrompt));
          if (publicPrompts.some((prompt) => rankedNormalized.has(normalizePrompt(prompt)))) {
            throw new ConflictException('A historically published question in the other bank has the same prompt');
          }
        }
        for (const [oppositeBank, prompts] of [[true, publicPrompts], [false, rankedPrompts]] as const) {
          if (!prompts.length) continue;
          const duplicate = await tx.$queryRaw<{ id: string }[]>`
            SELECT r.id FROM "QuestionRevision" r JOIN "Question" q ON q.id = r."questionId"
            WHERE q."rankedOnly" = ${oppositeBank} AND r."publishedAt" IS NOT NULL
              AND lower(regexp_replace(trim(r.prompt), '[[:space:]]+', ' ', 'g')) IN (
                SELECT lower(regexp_replace(trim(p), '[[:space:]]+', ' ', 'g')) FROM unnest(${prompts}::text[]) AS p
              )
            LIMIT 1
          `;
          if (duplicate.length) throw new ConflictException('A historically published question in the other bank has the same prompt');
        }
      }

      const now = new Date();
      const revisionIds = validated.map((v) => v.revisionId);
      const previousPublishedIds = validated
        .map((v) => v.previousPublishedRevisionId)
        .filter((value): value is string => Boolean(value));

      if ((action === 'publish' || action === 'approve-publish') && previousPublishedIds.length) {
        await tx.questionRevision.updateMany({
          where: { id: { in: previousPublishedIds } },
          data: { status: 'ARCHIVED' },
        });
      }

      if (action === 'submit') {
        await tx.questionRevision.updateMany({
          where: { id: { in: revisionIds } },
          data: { status: 'IN_REVIEW', version: { increment: 1 } },
        });
      } else if (action === 'approve') {
        await tx.questionRevision.updateMany({
          where: { id: { in: revisionIds } },
          data: { status: 'APPROVED', version: { increment: 1 }, approvedAt: now, reviewerId: actorId },
        });
      } else if (action === 'publish') {
        await tx.questionRevision.updateMany({
          where: { id: { in: revisionIds } },
          data: { status: 'PUBLISHED', version: { increment: 1 }, publisherId: actorId, publishedAt: now },
        });
        await tx.$executeRaw`
          UPDATE "Question" SET "publishedRevisionId" = "headRevisionId"
          WHERE id = ANY(${questionIds}::uuid[])
        `;
      } else {
        await tx.questionRevision.updateMany({
          where: { id: { in: revisionIds } },
          data: {
            status: 'PUBLISHED', version: { increment: 2 },
            approvedAt: now, reviewerId: actorId, publisherId: actorId, publishedAt: now,
          },
        });
        await tx.$executeRaw`
          UPDATE "Question" SET "publishedRevisionId" = "headRevisionId"
          WHERE id = ANY(${questionIds}::uuid[])
        `;
      }

      if (action === 'submit' || action === 'approve' || action === 'approve-publish') {
        const decisionAction = action === 'submit' ? 'SUBMITTED' : 'APPROVED';
        await tx.reviewDecision.createMany({
          data: validated.map((v) => ({
            revisionId: v.revisionId,
            actorId,
            action: decisionAction,
            note: '',
            assignmentId: v.assignmentId,
          })),
        });
        const assignmentIds = validated
          .map((v) => v.assignmentId)
          .filter((value): value is string => Boolean(value));
        if (assignmentIds.length) {
          await tx.explanationAssignment.updateMany({
            where: { id: { in: assignmentIds } },
            data: { status: decisionAction, version: { increment: 1 } },
          });
        }
      }

      const auditRows: Prisma.AdminAuditLogCreateManyInput[] = [];
      for (const v of validated) {
        if (action === 'approve-publish') {
          if (v.assignmentId) {
            auditRows.push({ actorId, action: 'explanation.approve', entity: 'assignment', entityId: v.assignmentId, data: { revisionId: v.revisionId } });
          }
          auditRows.push({
            actorId, action: 'question.approve', entity: 'question', entityId: v.questionId,
            data: { revisionId: v.revisionId, ...(v.selfApproval && { selfApproval: true }) },
          });
          auditRows.push({
            actorId, action: 'question.publish', entity: 'question', entityId: v.questionId,
            data: { revisionId: v.revisionId },
          });
        } else {
          if (v.assignmentId && action === 'approve') {
            auditRows.push({ actorId, action: 'explanation.approve', entity: 'assignment', entityId: v.assignmentId, data: { revisionId: v.revisionId } });
          }
          auditRows.push({
            actorId, action: 'question.' + action, entity: 'question', entityId: v.questionId,
            data: { revisionId: v.revisionId, ...(v.selfApproval && { selfApproval: true }) },
          });
        }
      }
      await tx.adminAuditLog.createMany({ data: auditRows });
      return validated.length;
    }).then((count) => {
      invalidateCatalogCache();
      return count;
    });
  }

  async head(tx: Prisma.TransactionClient, questionId: string, version?: number): Promise<Revision> {
    const question = await tx.question.findUnique({
      where: { id: questionId }, select: { headRevision: { include: revisionDetails } },
    });
    if (!question?.headRevision) throw new NotFoundException('Question not found');
    const latest = question.headRevision;
    if (version !== undefined && latest.version !== version) {
      throw new ConflictException('This question changed. Reopen it before editing.');
    }
    return latest;
  }

  async saveExplanation(tx: Prisma.TransactionClient, latest: Revision, actorId: string, explanation: string,
    explanationImageId: string | null | undefined, summary?: string) {
    if (!['DRAFT', 'CHANGES_REQUESTED'].includes(latest.status)) throw new ConflictException('Explanation is awaiting review');
    const input = {
      ...this.content(latest), explanation,
      explanationImageId: explanationImageId === undefined ? latest.explanationImageId : explanationImageId,
      changeSummary: summary ?? 'ရှင်းလင်းချက် ပြင်ဆင်သည်။',
    };
    await this.validateAttachments(tx, input, actorId, latest);
    return this.snapshot(tx, latest, input, actorId, 'question.explanation.edit');
  }

  async transitionIn(tx: Prisma.TransactionClient, latest: Revision, action: QuestionAction, actorId: string,
    note?: string, assignmentId?: string): Promise<Revision> {
    const staff = await staffAccessFor(tx, actorId);
    if (action !== 'approve-publish') return this.applyTransition(tx, latest, action, actorId, staff, note, assignmentId);
    if (!canApproveQuestion(staff.permissions, latest.question.creatorId, actorId) ||
        !canPublishQuestion(staff.permissions, latest.question.creatorId, actorId)) {
      throw new ForbiddenException('Permission required');
    }
    const approved = await this.applyTransition(tx, latest, 'approve', actorId, staff, note);
    return this.applyTransition(tx, approved, 'publish', actorId, staff);
  }

  private async applyTransition(tx: Prisma.TransactionClient, latest: Revision,
    action: Exclude<QuestionAction, 'approve-publish'>, actorId: string,
    { permissions: codes, superadmin }: Awaited<ReturnType<typeof staffAccessFor>>,
    note?: string, assignmentId?: string): Promise<Revision> {
    const { questionId } = latest;
    if (latest.question.rankedOnly && !assignmentId) this.requireBank(codes);
    const assignment = await tx.explanationAssignment.findFirst({
      where: { questionId, status: { in: activeAssignmentStates } },
    });
    if (action === 'submit' && assignmentId) {
      requireCode(codes, p.explanation);
      if (assignment?.id !== assignmentId || assignment.assigneeId !== actorId || assignment.workingRevisionId !== latest.id ||
          !['ASSIGNED', 'CHANGES_REQUESTED'].includes(assignment.status)) throw new ForbiddenException('Assignment required');
    } else if (action === 'submit' || action === 'revise') {
      this.checkEditor(codes, latest, actorId);
      if (assignment) throw new ConflictException('This draft is assigned to an explanation writer');
    } else if (action === 'approve') {
      if (!canApproveQuestion(codes, latest.question.creatorId, actorId)) throw new ForbiddenException('Permission required');
    } else if (action === 'publish') {
      if (!canPublishQuestion(codes, latest.question.creatorId, actorId)) throw new ForbiddenException('Permission required');
    } else {
      requireCode(codes, action === 'archive' ? p.archive : p.review);
    }

    if (action === 'revise') {
      if (!['PUBLISHED', 'ARCHIVED'].includes(latest.status)) throw new ConflictException('A working revision already exists');
      return this.snapshot(tx, latest, { ...this.content(latest), changeSummary: note ?? 'မူကြမ်းအသစ် ဖွင့်သည်။' }, actorId, 'question.revise');
    }
    if (action === 'archive') {
      if (assignment || (latest.status === 'ARCHIVED' && !latest.question.publishedRevisionId)) {
        throw new ConflictException('Close the active assignment before archiving or refresh this question');
      }
      const revisionIds = [latest.id, latest.question.publishedRevisionId].filter((value): value is string => Boolean(value));
      await tx.question.update({ where: { id: questionId }, data: { publishedRevisionId: null } });
      await tx.questionRevision.updateMany({ where: { id: { in: revisionIds } }, data: { status: 'ARCHIVED', version: { increment: 1 } } });
      await audit(tx, actorId, 'question.archive', 'question', questionId, { revisionId: latest.id });
      return this.head(tx, questionId);
    }

    const expected = { submit: 'DRAFT', return: 'IN_REVIEW', approve: 'IN_REVIEW', publish: 'APPROVED' } as const;
    if (latest.status !== expected[action]) throw new ConflictException('This action is unavailable for the current revision');
    const selfApproval = action === 'approve' && !independentReviewer(latest, actorId);
    if (selfApproval && !canSelfApprove(codes, superadmin)) {
      throw new ForbiddenException('A different reviewer must approve this revision');
    }
    if (assignment && assignment.workingRevisionId !== latest.id) throw new ConflictException('The assignment is stale');
    const status = { submit: 'IN_REVIEW', return: 'CHANGES_REQUESTED', approve: 'APPROVED', publish: 'PUBLISHED' } as const;
    if (action === 'publish') {
      if (!latest.approvedAt || !latest.reviewerId) throw new ConflictException('Approve this revision before publishing');
      const duplicate = await tx.$queryRaw<{ id: string }[]>`
        SELECT r.id FROM "QuestionRevision" r JOIN "Question" q ON q.id = r."questionId"
        WHERE q."rankedOnly" <> ${latest.question.rankedOnly} AND r."publishedAt" IS NOT NULL
          AND lower(regexp_replace(trim(r.prompt), '[[:space:]]+', ' ', 'g')) =
              lower(regexp_replace(trim(${latest.prompt}), '[[:space:]]+', ' ', 'g'))
        LIMIT 1
      `;
      if (duplicate.length) throw new ConflictException('A historically published question in the other bank has the same prompt');
      if (latest.question.publishedRevisionId) {
        await tx.questionRevision.update({ where: { id: latest.question.publishedRevisionId }, data: { status: 'ARCHIVED' } });
      }
    }
    await tx.questionRevision.update({
      where: { id: latest.id }, data: {
        status: status[action], version: { increment: 1 },
        ...(action === 'approve' ? { approvedAt: new Date(), reviewerId: actorId } : {}),
        ...(action === 'publish' ? { publisherId: actorId, publishedAt: new Date() } : {}),
      },
    });
    if (action === 'publish') {
      await tx.question.update({ where: { id: questionId }, data: { publishedRevisionId: latest.id } });
    } else {
      const decision = { submit: 'SUBMITTED', return: 'CHANGES_REQUESTED', approve: 'APPROVED' } as const;
      await tx.reviewDecision.create({ data: {
        revisionId: latest.id, actorId, action: decision[action], note: note ?? '', assignmentId: assignment?.id,
      } });
      if (assignment) {
        await tx.explanationAssignment.update({
          where: { id: assignment.id }, data: { status: decision[action], version: { increment: 1 } },
        });
        await audit(tx, actorId, 'explanation.' + action, 'assignment', assignment.id, { revisionId: latest.id });
      }
    }
    await audit(tx, actorId, 'question.' + action, 'question', questionId, {
      revisionId: latest.id, ...(selfApproval && { selfApproval: true }),
    });
    return this.head(tx, questionId);
  }

  private content(revision: Revision): QuestionInput {
    const { topicId, prompt, explanation, type, difficulty, tags, references, imageId, explanationImageId } = revision;
    return {
      topicId, prompt, explanation, type, difficulty, tags, references, imageId, explanationImageId,
      options: revision.options.map(({ text, isCorrect }) => ({ text, isCorrect })),
    };
  }

  private async withReturnFeedback(tx: Prisma.TransactionClient, revision: Revision) {
    if (revision.status !== 'CHANGES_REQUESTED') return revision;
    const decisions = await tx.reviewDecision.findMany({ where: { revisionId: revision.id, action: 'CHANGES_REQUESTED' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 });
    return { ...revision, decisions };
  }

  private async snapshot(tx: Prisma.TransactionClient, previous: Revision, input: QuestionInput, actorId: string, action: string) {
    if (previous.status !== 'PUBLISHED' && previous.status !== 'ARCHIVED') {
      await tx.questionRevision.update({ where: { id: previous.id }, data: { status: 'ARCHIVED' } });
    }
    const changedExplanation = previous.explanation !== input.explanation || previous.explanationImageId !== input.explanationImageId;
    const next = await tx.questionRevision.create({
      data: {
        ...writeContent({ ...input, changeSummary: input.changeSummary ?? 'မေးခွန်း ပြင်ဆင်သည်။' }),
        questionId: previous.questionId, number: previous.number + 1, version: previous.version + 1,
        authorId: actorId, editorId: actorId,
        explanationAuthorId: changedExplanation || action === 'question.explanation.edit' ? actorId : previous.explanationAuthorId,
      },
    });
    await tx.question.update({ where: { id: previous.questionId }, data: { headRevisionId: next.id, topicId: input.topicId } });
    await audit(tx, actorId, action, 'question', previous.questionId, { revisionId: next.id, previousRevisionId: previous.id });
    return this.head(tx, previous.questionId);
  }

  private async assertTopic(tx: Prisma.TransactionClient, topicId: string) {
    if (!(await tx.topic.findUnique({ where: { id: topicId }, select: { id: true } }))) throw new BadRequestException('Choose a valid topic');
  }

  private async validateAttachments(tx: Prisma.TransactionClient, input: QuestionInput, actorId: string, previous?: Revision) {
    const ids = [...new Set([
      input.imageId !== previous?.imageId ? input.imageId : null,
      input.explanationImageId !== previous?.explanationImageId ? input.explanationImageId : null,
    ].filter((value): value is string => Boolean(value)))];
    if (ids.length && await tx.questionAsset.count({ where: { id: { in: ids }, ownerId: actorId } }) !== ids.length) {
      throw new BadRequestException('Choose an image uploaded by this account');
    }
  }

  private async assertEditor(tx: Prisma.TransactionClient, latest: Revision, actorId: string) {
    const codes = await codesFor(tx, actorId);
    if (latest.question.rankedOnly) this.requireBank(codes);
    this.checkEditor(codes, latest, actorId);
  }

  private requireBank(codes: string[]) {
    if (!rankedBankAccess(codes)) throw new NotFoundException('Question not found');
  }

  private checkEditor(codes: string[], latest: Revision, actorId: string) {
    if (!editable(codes, latest.question.creatorId, actorId)) throw new ForbiddenException('Editing permission required');
  }

  private async assertNoAssignment(tx: Prisma.TransactionClient, questionId: string) {
    if (await tx.explanationAssignment.findFirst({ where: { questionId, status: { in: activeAssignmentStates } }, select: { id: true } })) {
      throw new ConflictException('This draft is assigned to an explanation writer');
    }
  }
}
