import { createHash } from 'node:crypto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { LearningFilters, PracticePoolQuery } from './contracts';
import type { Curriculum } from './curriculum';
import { readableRevision, readableSql } from './entitlements';
import {
  isRevisionReadableByScopes,
  isTopLevelDb,
  readEntitlementScopes,
  sharedCatalogCache,
  type CachedTopicPoolSnapshot,
} from './catalog-cache';

export function contentVersionFor(revisions: { id: string; updatedAt: Date }[]): string {
  if (!revisions.length) return '';
  const fingerprint = revisions.map((r) => `${r.id}:${r.updatedAt.toISOString()}`).sort().join('\n');
  return createHash('sha256').update(fingerprint).digest('hex').slice(0, 16);
}

export const catalogLabel = { id: true, name: true } as const;
export const publicPublication = { status: 'PUBLISHED', publishedFor: { isNot: null }, question: { rankedOnly: false } } as const;

export type PracticeBank = LearningFilters['bank'];

// The current one-mark syllabus excludes these chapters. Preserve past papers and history.
export const currentChapters: Prisma.QuestionRevisionWhereInput = {
  OR: [
    { topic: { chapterNumber: null } },
    { topic: { subject: { schoolGrade: null } } },
    { topic: { subject: { curriculumSubject: null } } },
    { NOT: [
      { topic: { chapterNumber: 2, subject: { schoolGrade: 'G12', curriculumSubject: 'MATHEMATICS' } } },
      { topic: { chapterNumber: 6, subject: { schoolGrade: 'G12', curriculumSubject: 'ECONOMICS' } } },
    ] },
  ],
};
export const currentChaptersSql = Prisma.sql`(
  s."schoolGrade" = 'G12' AND ((s."curriculumSubject" = 'MATHEMATICS' AND t."chapterNumber" = 2)
    OR (s."curriculumSubject" = 'ECONOMICS' AND t."chapterNumber" = 6))
) IS NOT TRUE`;

export function bankScope(bank: PracticeBank): Prisma.QuestionRevisionWhereInput {
  if (!bank) return {};
  const past = { tags: { has: 'past-question' } };
  return bank === 'PAST' ? { ...past, topic: { subject: { schoolGrade: 'G12' } } } : { AND: [currentChapters, { NOT: past }] };
}

export function practiceOptions(rows: { type: string; tags: string[] }[]) {
  const types = new Map<string, Set<string>>();
  for (const { type: raw, tags } of rows) {
    const type = raw === 'SINGLE_CHOICE' && tags.includes('fill-blank') ? 'FILL_BLANK' : raw;
    const sections = types.get(type) ?? new Set<string>();
    for (const tag of tags) if (tag.startsWith('subsection:') && tag.slice(11).trim()) sections.add(tag.slice(11));
    types.set(type, sections);
  }
  return [...types].map(([type, sections]) => ({
    type, subsections: [...sections].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
  }));
}

function matchesQuizTypeAndSection(
  rev: { type: string; tags: string[]; difficulty?: string },
  quizType?: LearningFilters['quizType'],
  subsection?: string,
  difficulties?: LearningFilters['difficulties'],
): boolean {
  if (quizType === 'FILL_BLANK') {
    if (rev.type !== 'SINGLE_CHOICE' || !rev.tags.includes('fill-blank')) return false;
  } else if (quizType === 'SINGLE_CHOICE') {
    if (rev.type !== 'SINGLE_CHOICE' || rev.tags.includes('fill-blank')) return false;
  } else if (quizType && rev.type !== quizType) {
    return false;
  }
  if (subsection && !rev.tags.includes('subsection:' + subsection)) return false;
  if (difficulties?.length && (!rev.difficulty || !difficulties.includes(rev.difficulty as never))) return false;
  return true;
}

async function loadTopicPoolSnapshot(
  tx: Prisma.TransactionClient,
  subjectId: string,
  topicId: string,
  bank?: PracticeBank,
): Promise<CachedTopicPoolSnapshot> {
  const cacheKey = `${subjectId}:${topicId}:${bank ?? 'ALL'}`;
  const useCache = isTopLevelDb(tx);
  if (useCache) {
    const hit = sharedCatalogCache.topicPools.get(cacheKey);
    if (hit) return hit;
  }
  const topic = await tx.topic.findFirst({
    where: { id: topicId, subjectId },
    select: { id: true, name: true, chapterNumber: true, subject: { select: catalogLabel } },
  });
  if (!topic) throw new BadRequestException('Choose topics in this subject');
  const rows = await tx.questionRevision.findMany({
    where: { ...publicPublication, ...bankScope(bank), topicId },
    orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
    select: {
      id: true, questionId: true, prompt: true, type: true, tags: true, difficulty: true,
      explanation: true, updatedAt: true,
      question: { select: { premiumPackCode: true } },
      image: { select: { id: true, alt: true } },
      explanationImage: { select: { id: true, alt: true } },
      options: { orderBy: { position: 'asc' }, select: { id: true, text: true, isCorrect: true } },
    },
  });
  const snapshot: CachedTopicPoolSnapshot = {
    subject: topic.subject,
    topic: { id: topic.id, name: topic.name, chapterNumber: topic.chapterNumber },
    revisions: rows.map(({ question, ...rest }) => ({ ...rest, premiumPackCode: question.premiumPackCode })),
  };
  if (useCache) sharedCatalogCache.topicPools.set(cacheKey, snapshot);
  return snapshot;
}

export async function topics(tx: Prisma.TransactionClient, userId: string, subjectId: string, curriculum?: Curriculum, bank?: PracticeBank) {
  if (curriculum) await curriculum.assertSubjectEligible(tx, userId, subjectId);
  const scopes = await readEntitlementScopes(tx, userId);
  const useCache = isTopLevelDb(tx);
  const cacheKey = `${subjectId}:${bank ?? 'ALL'}`;
  let catalog = useCache ? sharedCatalogCache.subjectTopics.get(cacheKey) : undefined;
  if (!catalog) {
    const scope = { ...publicPublication, ...bankScope(bank) };
    const chapters = await tx.topic.findMany({
      where: { subjectId, revisions: { some: scope } },
      orderBy: [{ chapterNumber: 'asc' }, { name: 'asc' }],
      select: {
        ...catalogLabel, chapterNumber: true,
        revisions: {
          where: scope,
          select: { id: true, updatedAt: true, type: true, tags: true, question: { select: { premiumPackCode: true } } },
        },
      },
    });
    catalog = chapters.map(({ revisions, ...topic }) => ({
      ...topic,
      revisions: revisions.map(({ question, ...rev }) => ({ ...rev, premiumPackCode: question.premiumPackCode })),
    }));
    if (useCache) sharedCatalogCache.subjectTopics.set(cacheKey, catalog);
  }
  if (bank) {
    return catalog.map(({ revisions, ...topic }) => {
      const readableRevs = revisions.filter((rev) =>
        isRevisionReadableByScopes(scopes, topic.chapterNumber, subjectId, rev.premiumPackCode),
      );
      return {
        ...topic,
        locked: readableRevs.length === 0,
        practiceOptions: practiceOptions(readableRevs),
        contentVersion: contentVersionFor(readableRevs),
      };
    });
  }
  return catalog.map(({ revisions, ...topic }) => {
    const readable = revisions.some((rev) =>
      isRevisionReadableByScopes(scopes, topic.chapterNumber, subjectId, rev.premiumPackCode),
    );
    return { ...topic, locked: !readable };
  });
}

async function validateTopics(tx: Prisma.TransactionClient, { subjectId, topicIds }: LearningFilters) {
  if (topicIds?.length && await tx.topic.count({ where: { subjectId, id: { in: topicIds } } }) !== topicIds.length) {
    throw new BadRequestException('Choose topics in this subject');
  }
}

function practiceFilterWhere(filters: LearningFilters, readable: Prisma.QuestionRevisionWhereInput): Prisma.QuestionRevisionWhereInput {
  return {
    ...publicPublication, topic: { subjectId: filters.subjectId },
    AND: [
      readable, bankScope(filters.bank),
      ...(filters.quizType === 'FILL_BLANK' ? [{ tags: { has: 'fill-blank' } }]
        : filters.quizType === 'SINGLE_CHOICE' ? [{ NOT: { tags: { has: 'fill-blank' } } }] : []),
      ...(filters.subsection ? [{ tags: { has: 'subsection:' + filters.subsection } }] : []),
    ],
    ...(filters.quizType && { type: filters.quizType === 'FILL_BLANK' ? 'SINGLE_CHOICE' : filters.quizType }),
    ...(filters.topicIds?.length && { topicId: { in: filters.topicIds } }),
    ...(filters.difficulties?.length && { difficulty: { in: filters.difficulties } }),
  };
}

export async function available(tx: Prisma.TransactionClient, userId: string, filters: LearningFilters, curriculum?: Curriculum) {
  if (curriculum) await curriculum.assertSubjectEligible(tx, userId, filters.subjectId);
  if (isTopLevelDb(tx) && filters.topicIds?.length === 1) {
    const topicId = filters.topicIds[0]!;
    const [snapshot, scopes] = await Promise.all([
      loadTopicPoolSnapshot(tx, filters.subjectId, topicId, filters.bank),
      readEntitlementScopes(tx, userId),
    ]);
    return snapshot.revisions.filter((rev) =>
      isRevisionReadableByScopes(scopes, snapshot.topic.chapterNumber, filters.subjectId, rev.premiumPackCode) &&
      matchesQuizTypeAndSection(rev, filters.quizType, filters.subsection, filters.difficulties),
    ).length;
  }
  await validateTopics(tx, filters);
  return tx.questionRevision.count({
    where: practiceFilterWhere(filters, await readableRevision(tx, userId)),
  });
}

export async function practicePool(tx: Prisma.TransactionClient, userId: string, query: PracticePoolQuery, curriculum?: Curriculum) {
  if (curriculum) await curriculum.assertSubjectEligible(tx, userId, query.subjectId);
  const [snapshot, scopes] = await Promise.all([
    loadTopicPoolSnapshot(tx, query.subjectId, query.topicId, query.bank),
    readEntitlementScopes(tx, userId),
  ]);
  const readableTopicRevisions = snapshot.revisions.filter((rev) =>
    isRevisionReadableByScopes(scopes, snapshot.topic.chapterNumber, query.subjectId, rev.premiumPackCode),
  );
  const topicVersion = contentVersionFor(readableTopicRevisions);
  const filtered = readableTopicRevisions.filter((rev) =>
    matchesQuizTypeAndSection(rev, query.quizType, query.subsection),
  );
  const sliced = filtered.slice(0, 500);
  const version = contentVersionFor(sliced);
  const totalCount = filtered.length;
  const topicSummary = snapshot.topic;
  if (query.knownVersion && query.knownVersion === version) {
    return {
      unchanged: true, version, topicVersion, subject: snapshot.subject, topic: topicSummary,
      count: sliced.length, totalCount, items: [],
    };
  }
  const bookmarks = sliced.length
    ? await tx.questionBookmark.findMany({
      where: { userId, questionId: { in: sliced.map((r) => r.questionId) } },
      select: { questionId: true },
    })
    : [];
  const bookmarkedIds = new Set(bookmarks.map(({ questionId }) => questionId));
  return {
    unchanged: false, version, topicVersion, subject: snapshot.subject, topic: topicSummary,
    count: sliced.length, totalCount,
    items: sliced.map((r) => ({
      revisionId: r.id, questionId: r.questionId, prompt: r.prompt, type: r.type,
      fillBlank: r.type === 'SINGLE_CHOICE' && r.tags.includes('fill-blank'),
      explanation: r.explanation, image: r.image, explanationImage: r.explanationImage,
      options: r.options, bookmarked: bookmarkedIds.has(r.questionId),
    })),
  };
}

export async function buildChapter1Bundle(tx: Prisma.TransactionClient) {
  const rows = await tx.topic.findMany({
    where: { chapterNumber: 1, revisions: { some: publicPublication } },
    orderBy: [{ subject: { sortOrder: 'asc' } }, { subject: { name: 'asc' } }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      chapterNumber: true,
      subject: { select: { id: true, name: true, schoolGrade: true } },
      revisions: {
        where: publicPublication,
        orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          questionId: true,
          prompt: true,
          type: true,
          tags: true,
          explanation: true,
          updatedAt: true,
          image: { select: { id: true, alt: true } },
          explanationImage: { select: { id: true, alt: true } },
          options: { orderBy: { position: 'asc' }, select: { id: true, text: true, isCorrect: true } },
        },
      },
    },
  });
  let questionCount = 0;
  const topicsOut = rows.map((t) => {
    const currentRevs = t.revisions.filter((r) => !r.tags.includes('past-question'));
    const pastRevs = t.subject.schoolGrade === 'G12'
      ? t.revisions.filter((r) => r.tags.includes('past-question'))
      : [];
    questionCount += t.revisions.length;
    return {
      subject: { id: t.subject.id, name: t.subject.name, schoolGrade: t.subject.schoolGrade },
      topic: { id: t.id, name: t.name, chapterNumber: 1 as const },
      currentTopicVersion: contentVersionFor(currentRevs),
      pastTopicVersion: contentVersionFor(pastRevs),
      allTopicVersion: contentVersionFor(t.revisions),
      revisions: t.revisions.map((r) => ({
        revisionId: r.id,
        questionId: r.questionId,
        updatedAt: r.updatedAt.toISOString(),
        past: r.tags.includes('past-question'),
        subsections: r.tags
          .filter((tag) => tag.startsWith('subsection:') && tag.slice(11).trim())
          .map((tag) => tag.slice(11)),
        prompt: r.prompt,
        type: r.type,
        fillBlank: r.type === 'SINGLE_CHOICE' && r.tags.includes('fill-blank'),
        explanation: r.explanation,
        image: r.image,
        explanationImage: r.explanationImage,
        options: r.options,
      })),
    };
  });
  return {
    formatVersion: 1 as const,
    generatedAt: new Date().toISOString(),
    topicCount: topicsOut.length,
    questionCount,
    topics: topicsOut,
  };
}

// Use the finalization time for exams and the answer time for normal practice.
export const attempts = (userId: string) => Prisma.sql`
  SELECT r."questionId", r."topicId", s."subjectId", a."itemId", a."isCorrect", a."answeredAt"
  FROM "PracticeSession" s
  JOIN "PracticeItem" i ON i."sessionId" = s.id
  JOIN "Answer" a ON a."itemId" = i.id
  JOIN "QuestionRevision" r ON r.id = i."revisionId"
  WHERE s."userId" = ${userId}::uuid AND s."competitionEventId" IS NULL`;

export const reviewAttempts = (userId: string) => Prisma.sql`
  SELECT DISTINCT ON ("questionId") "questionId", "isCorrect" AS mastered, "answeredAt",
    "topicId", "subjectId", "itemId"
  FROM (
    SELECT *, bool_or(NOT "isCorrect") OVER (PARTITION BY "questionId") AS "wasWrong"
    FROM (${attempts(userId)}) attempts
  ) past WHERE "wasWrong"
  ORDER BY "questionId", "answeredAt" DESC, "itemId" DESC`;

export type QuestionPool = 'CATALOG' | 'BOOKMARKS' | 'REVIEW';

export async function retryRevisions(
  tx: Prisma.TransactionClient, userId: string, subjectId: string, questionIds: string[],
) {
  if (!questionIds.length) return [];
  const revisions = await tx.questionRevision.findMany({
    where: {
      ...publicPublication, questionId: { in: questionIds }, topic: { subjectId },
      AND: await readableRevision(tx, userId),
    },
    select: { id: true, questionId: true },
  });
  const byQuestion = new Map(revisions.map((revision) => [revision.questionId, revision]));
  return [...new Set(questionIds)].flatMap((id) => byQuestion.get(id) ?? []);
}

export async function chooseRevisions(
  tx: Prisma.TransactionClient, userId: string, filters: LearningFilters, count: number,
  pool: QuestionPool = 'CATALOG', questionId?: string, allowMultiple = true, curriculum?: Curriculum,
  allowFillBlank = true,
) {
  let profile = null;
  if (curriculum) {
    await curriculum.assertSubjectEligible(tx, userId, filters.subjectId);
    profile = await curriculum.requireProfile(tx, userId);
  }
  await validateTopics(tx, filters);
  const poolFilter = pool === 'BOOKMARKS'
    ? Prisma.sql`JOIN "QuestionBookmark" b ON b."questionId" = q.id AND b."userId" = ${userId}::uuid`
    : pool === 'REVIEW'
      ? Prisma.sql`JOIN (${reviewAttempts(userId)}) review ON review."questionId" = q.id
        AND (${Boolean(questionId)} OR NOT review.mastered)`
      : Prisma.empty;
  const rows = await tx.$queryRaw<{ id: string }[]>`
    WITH seen AS (
      SELECT r."questionId", max(s."createdAt") AS "lastSeen"
      FROM "PracticeSession" s JOIN "PracticeItem" i ON i."sessionId" = s.id
      JOIN "QuestionRevision" r ON r.id = i."revisionId"
      WHERE s."userId" = ${userId}::uuid GROUP BY r."questionId"
    )
    SELECT r.id FROM "Question" q
    JOIN "QuestionRevision" r ON q."publishedRevisionId" = r.id
    JOIN "Topic" t ON r."topicId" = t.id
    JOIN "Subject" s ON t."subjectId" = s.id
    ${poolFilter}
    LEFT JOIN seen ON seen."questionId" = q.id
    WHERE r.status = 'PUBLISHED' AND NOT q."rankedOnly" AND t."subjectId" = ${filters.subjectId}::uuid
      AND ${curriculum ? curriculum.subjectSqlFor(Prisma.sql`s`, profile) : Prisma.sql`TRUE`}
      AND ${readableSql(userId, Prisma.sql`q`, Prisma.sql`t`)}
      ${filters.topicIds?.length ? Prisma.sql`AND t.id IN (${Prisma.join(filters.topicIds.map((id) => Prisma.sql`${id}::uuid`))})` : Prisma.empty}
      ${filters.difficulties?.length ? Prisma.sql`AND r.difficulty IN (${Prisma.join(filters.difficulties.map((d) => Prisma.sql`${d}::"Difficulty"`))})` : Prisma.empty}
      ${filters.bank === 'PAST' ? Prisma.sql`AND s."schoolGrade" = 'G12' AND 'past-question' = ANY(r.tags)`
        : filters.bank === 'CURRENT' ? Prisma.sql`AND ${currentChaptersSql} AND NOT ('past-question' = ANY(r.tags))` : Prisma.empty}
      ${filters.quizType ? Prisma.sql`AND r.type = ${filters.quizType === 'FILL_BLANK' ? 'SINGLE_CHOICE' : filters.quizType}::"QuestionType"` : Prisma.empty}
      ${filters.quizType === 'FILL_BLANK' ? Prisma.sql`AND 'fill-blank' = ANY(r.tags)`
        : filters.quizType === 'SINGLE_CHOICE' ? Prisma.sql`AND NOT ('fill-blank' = ANY(r.tags))` : Prisma.empty}
      ${filters.subsection ? Prisma.sql`AND ${'subsection:' + filters.subsection} = ANY(r.tags)` : Prisma.empty}
      ${questionId ? Prisma.sql`AND q.id = ${questionId}::uuid` : Prisma.empty}
      ${allowMultiple ? Prisma.empty : Prisma.sql`AND r.type <> 'MULTIPLE_CHOICE'`}
      ${allowFillBlank ? Prisma.empty : Prisma.sql`AND NOT ('fill-blank' = ANY(r.tags))`}
    ORDER BY seen."lastSeen" ASC NULLS FIRST, random(), r.id
    LIMIT ${count}
  `;
  if (!rows.length) throw new NotFoundException('No published questions match these filters');
  return rows;
}
