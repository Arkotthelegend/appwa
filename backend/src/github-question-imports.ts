import { BadRequestException, ConflictException, HttpException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { CurriculumSubject, Prisma, QuestionImport, SchoolGrade } from '@prisma/client';
import { applicabilityFor } from './curriculum';
import { audit } from './audit';
import { codesFor, requireCode } from './auth';
import { read } from './contracts';
import { Database } from './database';
import { invalidateCatalogCache } from './catalog-cache';
import type { PreviewImport, SourceMapping } from './github-import-contracts';
import {
  classifyItems, convertItems, importCounts, promptKey, type Candidate, type ExistingQuestion, type ImportIssue, type Position, type SourceFileReport,
} from './github-import-content';
import { describeSource, GitHubQuestionSource, sourceLink } from './github-question-source';
import { permissions as p } from './permissions';
import { Questions } from './questions';
import { questionInput } from './workflow-contracts';

type CatalogPart = {
  id: string | null;
  name: string;
  schoolGrade?: SchoolGrade;
  curriculumSubject?: CurriculumSubject;
};
type Destination = { subject: CatalogPart; topic: CatalogPart };
type Discovery = { repository: string; commit: string; treeSha: string };
type Snapshot = Omit<Discovery, 'treeSha'> & {
  mapping: SourceMapping; files: SourceFileReport[]; destination: Destination;
  candidates: Candidate[]; sourceIssues: ImportIssue[]; eligible: Position[]; rankedOnly?: boolean;
  selectQuestions?: boolean;
};
type Result = {
  mapping: SourceMapping; files: SourceFileReport[]; destination: Destination;
  counts: ReturnType<typeof importCounts>; issues: ImportIssue[];
  createdItems: (Position & { questionId: string })[];
  rankedOnly?: boolean;
  selectedQuestions?: Position[];
};

const sessionLifetimeMs = 60 * 60_000;
const maxItems = 500;
const maxDrafts = 250;
const json = (data: object) => JSON.parse(JSON.stringify(data)) as Prisma.InputJsonObject;
const sourceLabel = (value: string) => value.normalize().replace(/\s+/gu, ' ').trim().toLowerCase();
const positionKey = ({ path, number }: Position) => JSON.stringify([path, number]);
const comparableRevision = {
  topicId: true, prompt: true, type: true, tags: true, options: { where: { isCorrect: true }, select: { text: true, isCorrect: true } },
} satisfies Prisma.QuestionRevisionSelect;

@Injectable()
export class GitHubQuestionImports {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Questions) private readonly questions: Questions,
    @Inject(GitHubQuestionSource) private readonly github: GitHubQuestionSource,
  ) {}

  async discover(repository: string, actorId: string) {
    const { treeSha, ...discovery } = await this.github.discover(repository);
    const session = await this.session(actorId, 'discovery', { repository, commit: discovery.commit, treeSha });
    return { ...discovery, discoveryId: session.id };
  }

  async preview(input: PreviewImport, actorId: string) {
    if (input.rankedOnly) requireCode(await codesFor(this.db, actorId), p.competition);
    const record = await this.loadSession(this.db, input.discoveryId, actorId, 'discovery');
    const { repository, commit, treeSha } = record.snapshot as unknown as Discovery;
    const { mapping } = input;
    const destination = await this.previewDestination(input.destination);
    await this.checkGrade(this.db, destination.topic.id, mapping.grade);
    const listing = await this.github.pinnedFiles(repository, treeSha);
    const sourceFiles = [...input.files].sort((a, b) => a.path < b.path ? -1 : a.path === b.path ? 0 : 1);
    for (const { path, kind } of sourceFiles) {
      if (!listing.has(path)) throw new BadRequestException('The selected file is absent from the pinned repository: ' + path);
      const { mapping: proposed, kind: proposedKind, inferredGrade } = describeSource(path);
      if (proposedKind !== 'other' && proposedKind !== kind) throw new BadRequestException('Confirm the recognized source type for ' + path);
      if (proposed && ((!inferredGrade && mapping.grade !== proposed.grade) ||
          sourceLabel(proposed.subject) !== sourceLabel(mapping.subject) || mapping.chapter !== proposed.chapter ||
          mapping.subsection !== proposed.subsection)) {
        throw new BadRequestException('Choose the matching source chapter or subsection for ' + path);
      }
    }

    const downloads = await Promise.all(sourceFiles.map(async ({ path, kind }) => {
      const file = listing.get(path)!;
      const provenance = { path, url: sourceLink(repository, commit, path), kind, blobSha: file.sha };
      try {
        const items = await this.github.download(repository, commit, file);
        return { file: { ...provenance, count: items.length }, items };
      } catch (error) {
        if (!(error instanceof HttpException)) throw error;
        return { file: { ...provenance, count: null, error: error.message }, items: [] };
      }
    }));
    const files = downloads.map(({ file }) => file);
    if (files.reduce((sum, file) => sum + (file.count ?? 0), 0) > maxItems) {
      throw new BadRequestException('Select fewer files. A preview supports up to 500 source items.');
    }
    const candidates: Candidate[] = [];
    const sourceIssues: ImportIssue[] = [];
    for (const { file, items } of downloads) {
      const converted = convertItems(file.path, file.url, file.kind, items, { rankedOnly: input.rankedOnly });
      const tag = mapping.subsection && 'subsection:' + mapping.subsection.trim();
      for (const candidate of converted.candidates) {
        if (tag && tag.length <= 45 && !candidate.input.tags.includes(tag)) {
          candidate.input.tags = [...candidate.input.tags, tag];
        }
        candidates.push(candidate);
      }
      sourceIssues.push(...converted.issues);
    }
    const existing = await this.existingQuestions(this.db, mapping, destination, input.rankedOnly);
    const { eligible, issues } = classifyItems(candidates, existing, sourceIssues);
    const counts = importCounts(files, issues, eligible.length);
    const blocked = counts.fileErrors ? 'Remove failed files from the selection or fix them in GitHub and discover again.'
      : eligible.length > maxDrafts && !input.selectQuestions ? 'Select fewer files. A batch supports up to 250 eligible drafts.'
      : !eligible.length && (!counts.alreadyPresent || !destination.topic.id) ? 'There are no eligible drafts in this selection.' : null;
    const snapshot: Snapshot = {
      repository, commit, mapping, files, destination, candidates, sourceIssues,
      eligible: eligible.map(({ path, number }) => ({ path, number })), rankedOnly: input.rankedOnly,
      ...(input.selectQuestions && { selectQuestions: true }),
    };
    const session = blocked ? null : await this.session(actorId, 'preview', snapshot);
    const samples = sourceFiles.flatMap(({ path }) => eligible.filter((item) => item.path === path).slice(0, 2));
    return { repository, commit, mapping, destination, files, counts, issues, samples, blocked,
      ...(input.selectQuestions && { questions: eligible.map(({ path, number, input }) => ({ path, number, prompt: input.prompt })) }),
      rankedOnly: input.rankedOnly, previewId: session?.id ?? null, expiresAt: session?.expiresAt ?? null };
  }

  async confirm(previewId: string, approveCatalog: boolean, actorId: string, selectedQuestions?: Position[]) {
    const session = await this.findSession(this.db, previewId, actorId, 'preview');
    const snapshot = session?.snapshot as unknown as Snapshot | undefined;
    const selectedKeys = selectedQuestions?.map(positionKey).sort();
    return this.db.$transaction(async (tx) => {
      if (snapshot) {
        // Serialize imports that can overlap in the same catalog, including whole chapters and subsections.
        const scope = 'github-question-import:' + snapshot.destination.subject.name;
        await tx.$queryRaw`SELECT true FROM pg_advisory_xact_lock(hashtextextended(${scope}, 0))`;
      }
      const codes = await codesFor(tx, actorId);
      requireCode(codes, p.create);
      const rankedOnly = Boolean(snapshot?.rankedOnly);
      if (rankedOnly) requireCode(codes, p.competition);
      const previous = await tx.questionImport.findUnique({ where: { previewId } });
      if (previous?.actorId === actorId) {
        const previousResult = previous.result as unknown as Result;
        if (previousResult.rankedOnly) requireCode(codes, p.competition);
        if (JSON.stringify(previousResult.selectedQuestions?.map(positionKey).sort()) !== JSON.stringify(selectedKeys)) {
          throw new ConflictException('This preview was already imported with a different question selection.');
        }
        return this.receipt(previous, true);
      }
      if (!session || !snapshot || session.expiresAt <= new Date()) throw this.expiredSession();
      const previewed = new Set(snapshot.eligible.map(positionKey));
      if (selectedKeys && (!snapshot.selectQuestions || selectedKeys.some((key) => !previewed.has(key)))) {
        throw new BadRequestException('Choose questions from the eligible items in this preview.');
      }
      if ((selectedKeys?.length ?? snapshot.eligible.length) > maxDrafts) {
        throw new BadRequestException('A batch supports up to 250 eligible drafts.');
      }
      const { repository, commit, mapping, files, destination } = snapshot;
      const current = await this.resolveDestination(tx, destination);
      await this.lockCatalog(tx, current);
      if (current.topic.id) {
        const repeat = await tx.questionImport.findUnique({ where: { selectionKey: this.selectionKey(snapshot, current.topic.id, selectedKeys) } });
        if (repeat) return this.receipt(repeat, true);
      }
      if ((!destination.subject.id && current.subject.id) || (!destination.topic.id && current.topic.id)) {
        throw new ConflictException('The catalog changed. Refresh and preview the destination again.');
      }
      const needsCatalog = !current.subject.id || !current.topic.id;
      if (needsCatalog) {
        requireCode(codes, p.catalog);
        if (!approveCatalog) throw new BadRequestException('Approve creation of the displayed subject or topic first');
      }
      await this.checkGrade(tx, current.topic.id, mapping.grade);
      const existing = await this.existingQuestions(tx, mapping, current, rankedOnly);
      const selected = selectedKeys && new Set(selectedKeys);
      const candidates = snapshot.candidates.filter((item) => !selected || selected.has(positionKey(item)))
        .map(({ input, ...position }) => ({ ...position, input: read(questionInput, input) }));
      const { eligible, issues } = classifyItems(candidates, existing, selected ? [] : snapshot.sourceIssues);
      if (eligible.some((item) => !previewed.has(positionKey(item)))) {
        throw new ConflictException('More items are now eligible. Preview the selection again before importing.');
      }
      if (!eligible.length && needsCatalog) throw new ConflictException('No eligible drafts remain. Choose an existing destination or preview again.');

      const subjectId = current.subject.id ?? await this.createCatalog(
        tx,
        actorId,
        'subject',
        current.subject.name,
        undefined,
        destination.subject.schoolGrade,
        destination.subject.curriculumSubject,
      );
      const chapterLabel = sourceLabel(mapping.chapter);
      const chapterNumber = /^[1-9][0-9]{0,2}$/.test(chapterLabel) ? Number(chapterLabel) : undefined;
      const topicId = current.topic.id ?? await this.createCatalog(
        tx, actorId, 'topic', current.topic.name, subjectId, undefined, undefined, chapterNumber,
      );
      const createdItems: Result['createdItems'] = [];
      for (const { path, number, input } of eligible) {
        const questionId = await this.questions.createDraftIn(tx, { ...input, topicId }, actorId, rankedOnly);
        createdItems.push({ path, number, questionId });
      }
      const counts = importCounts(files, issues, 0, createdItems.length);
      if (selectedKeys) counts.source = selectedKeys.length;
      const result: Result = {
        files, mapping, counts, issues, createdItems, ...(rankedOnly && { rankedOnly: true }),
        ...(selectedQuestions && { selectedQuestions }),
        destination: { subject: { id: subjectId, name: current.subject.name }, topic: { id: topicId, name: current.topic.name } },
      };
      const batch = await tx.questionImport.create({ data: {
        selectionKey: this.selectionKey(snapshot, topicId, selectedKeys), previewId, actorId, repository, commit,
        grade: mapping.grade, sourceSubject: sourceLabel(mapping.subject), chapter: sourceLabel(mapping.chapter),
        subsection: mapping.subsection, subjectId, topicId, result: json(result), questionIds: createdItems.map(({ questionId }) => questionId),
      } });
      await audit(tx, actorId, 'question.import.github', 'question-import', batch.id,
        { repository, commit, topicId, rankedOnly, ...counts });
      return this.receipt(batch, false);
    // At Read Committed, the reads after acquiring the advisory lock see the last committed import.
    }, { isolationLevel: 'ReadCommitted', maxWait: 5_000, timeout: 30_000 }).then((receipt) => {
      invalidateCatalogCache();
      return receipt;
    });
  }

  async history(actorId: string) {
    const rows = await this.db.questionImport.findMany({ where: { actorId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 20, select: { id: true, repository: true, commit: true, createdAt: true, result: true } });
    return rows.map(({ result, ...row }) => {
      const { mapping, destination, counts } = result as unknown as Result;
      return { ...row, mapping, destination, counts };
    });
  }

  async detail(batchId: string, actorId: string) {
    const batch = await this.db.questionImport.findFirst({ where: { id: batchId, actorId } });
    if (!batch) throw new NotFoundException('Import receipt not found');
    return this.receipt(batch, false);
  }

  private receipt(batch: QuestionImport, repeated: boolean) {
    const result = batch.result as unknown as Result;
    const { id, repository, commit, createdAt } = batch;
    const counts = repeated
      ? { ...result.counts, alreadyPresent: result.counts.alreadyPresent + result.counts.created, created: 0 } : result.counts;
    return { ...result, id, repository, commit, createdAt, counts, repeated, questionIds: batch.questionIds };
  }

  private selectionKey({ repository, commit, mapping, files, rankedOnly }: Snapshot, topicId: string, selectedQuestions?: string[]) {
    return createHash('sha256').update(JSON.stringify([
      repository, commit, mapping.grade, sourceLabel(mapping.subject), sourceLabel(mapping.chapter),
      mapping.subsection && sourceLabel(mapping.subsection), files.map(({ path, kind }) => [path, kind]), topicId,
      ...(rankedOnly ? [true] : []),
      ...(selectedQuestions ? [selectedQuestions] : []),
    ])).digest('hex');
  }

  private async session(actorId: string, kind: 'preview' | 'discovery', snapshot: object) {
    const now = new Date();
    await this.db.questionImportSession.deleteMany({ where: { expiresAt: { lte: now } } });
    return this.db.questionImportSession.create({ data: {
      actorId, kind, expiresAt: new Date(now.getTime() + sessionLifetimeMs), snapshot: json(snapshot),
    }, select: { id: true, expiresAt: true } });
  }

  private findSession(tx: Prisma.TransactionClient, id: string, actorId: string, kind: 'preview' | 'discovery') {
    return tx.questionImportSession.findFirst({ where: { id, actorId, kind, expiresAt: { gt: new Date() } } });
  }

  private async loadSession(tx: Prisma.TransactionClient, id: string, actorId: string, kind: 'preview' | 'discovery') {
    const record = await this.findSession(tx, id, actorId, kind);
    if (!record) throw this.expiredSession();
    return record;
  }

  private expiredSession() {
    return new NotFoundException('This import session expired or is unavailable. Discover and preview the source again.');
  }

  private async previewDestination(input: PreviewImport['destination']): Promise<Destination> {
    const subject = 'id' in input.subject
      ? await this.db.subject.findUnique({ where: { id: input.subject.id } })
      : {
        id: null,
        name: input.subject.name,
        schoolGrade: input.subject.schoolGrade,
        curriculumSubject: input.subject.curriculumSubject,
      };
    if (!subject) throw new BadRequestException('Choose an existing subject');
    const topic = 'id' in input.topic
      ? await this.db.topic.findUnique({ where: { id: input.topic.id } })
      : { id: null, name: input.topic.name };
    if (!topic || ('subjectId' in topic && topic.subjectId !== subject.id)) {
      throw new BadRequestException('Choose a topic in the selected subject');
    }
    const result: Destination = {
      subject: {
        id: subject.id,
        name: subject.name,
        ...(!subject.id && 'schoolGrade' in subject && subject.schoolGrade && subject.curriculumSubject ? {
          schoolGrade: subject.schoolGrade,
          curriculumSubject: subject.curriculumSubject,
        } : {}),
      },
      topic: { id: topic.id, name: topic.name },
    };
    const current = await this.resolveDestination(this.db, result);
    if ((!result.subject.id && current.subject.id) || (!result.topic.id && current.topic.id)) {
      throw new ConflictException('A subject or topic with this name already exists. Refresh the catalog and select the existing entry.');
    }
    return result;
  }

  private async resolveDestination(tx: Prisma.TransactionClient, expected: Destination): Promise<Destination> {
    const subject = await tx.subject.findUnique({
      where: expected.subject.id ? { id: expected.subject.id } : { name: expected.subject.name },
    });
    if (expected.subject.id && subject?.name !== expected.subject.name) {
      throw new ConflictException('The selected subject changed. Refresh and preview the destination again.');
    }
    const topic = subject ? await tx.topic.findUnique({
      where: expected.topic.id ? { id: expected.topic.id } : { subjectId_name: { subjectId: subject.id, name: expected.topic.name } },
    }) : null;
    if (expected.topic.id && (topic?.name !== expected.topic.name || topic.subjectId !== subject?.id)) {
      throw new ConflictException('The selected topic changed. Refresh and preview the destination again.');
    }
    return { subject: { id: subject?.id ?? null, name: expected.subject.name }, topic: { id: topic?.id ?? null, name: expected.topic.name } };
  }

  private async checkGrade(tx: Prisma.TransactionClient, topicId: string | null, grade: SourceMapping['grade']) {
    if (topicId && await tx.questionImport.findFirst({ where: { topicId, grade: { not: grade } }, select: { id: true } })) {
      throw new ConflictException('This topic is already mapped to another grade. Choose a grade-specific destination.');
    }
  }

  private async lockCatalog(tx: Prisma.TransactionClient, { subject, topic }: Destination) {
    if (subject.id) {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Subject" WHERE id = ${subject.id}::uuid AND name = ${subject.name} FOR NO KEY UPDATE
      `;
      if (!rows.length) throw new ConflictException('The selected subject changed. Refresh and preview the destination again.');
    }
    if (topic.id) {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Topic" WHERE id = ${topic.id}::uuid AND "subjectId" = ${subject.id}::uuid
          AND name = ${topic.name} FOR NO KEY UPDATE
      `;
      if (!rows.length) throw new ConflictException('The selected topic changed. Refresh and preview the destination again.');
    }
  }

  private async existingQuestions(tx: Prisma.TransactionClient, mapping: SourceMapping, destination: Destination,
    rankedOnly = false): Promise<ExistingQuestion[]> {
    if (!destination.subject.id) return [];
    const family = await tx.questionImport.findMany({
      where: { subjectId: destination.subject.id, grade: mapping.grade,
        sourceSubject: sourceLabel(mapping.subject), chapter: sourceLabel(mapping.chapter) },
      select: { topicId: true, questionIds: true },
    });
    const scope = new Set(family.map(({ topicId }) => topicId));
    if (destination.topic.id) scope.add(destination.topic.id);
    if (!scope.size) return [];
    const importedIds = new Set(family.flatMap(({ questionIds }) => questionIds));
    const topicId = { in: [...scope] };
    const questions = await tx.question.findMany({
      where: { rankedOnly, OR: [{ headRevision: { topicId } }, { publishedRevision: { topicId } }, { id: { in: [...importedIds] } }] },
      select: { id: true, headRevision: { select: comparableRevision }, publishedRevision: { select: comparableRevision },
        revisions: { where: { number: 1, questionId: { in: [...importedIds] } }, select: comparableRevision } },
    });
    return questions.flatMap(({ id, headRevision, publishedRevision, revisions }) => {
      const current = [headRevision, publishedRevision].filter((revision) => revision !== null);
      const inScope = importedIds.has(id) ? current : current.filter((revision) => scope.has(revision.topicId));
      // Keep the source prompt recognizable after an editor rewrites or moves the imported question.
      const original = revisions[0];
      if (original && !inScope.some((revision) => promptKey(revision) === promptKey(original))) inScope.push(original);
      return inScope.map((revision) => ({ ...revision, questionId: id }));
    });
  }

  private async createCatalog(
    tx: Prisma.TransactionClient,
    actorId: string,
    kind: 'subject' | 'topic',
    name: string,
    subjectId?: string,
    schoolGrade?: SchoolGrade,
    curriculumSubject?: CurriculumSubject,
    chapterNumber?: number,
  ) {
    const row = kind === 'subject'
      ? await tx.subject.create({
        data: {
          name,
          ...(schoolGrade && curriculumSubject ? {
            schoolGrade,
            curriculumSubject,
            applicability: applicabilityFor(curriculumSubject),
          } : {}),
        },
      })
      : await tx.topic.create({ data: { name, subjectId: subjectId!, chapterNumber } });
    await audit(tx, actorId, kind + '.create', kind, row.id);
    return row.id;
  }
}
