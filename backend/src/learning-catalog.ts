import { createHash } from 'node:crypto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { LearningFilters, PracticePoolQuery } from './contracts';
import type { Curriculum } from './curriculum';
import { readableRevision, readableSql } from './entitlements';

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

export async function topics(tx: Prisma.TransactionClient, userId: string, subjectId: string, curriculum?: Curriculum, bank?: PracticeBank) {
  if (curriculum) await curriculum.assertSubjectEligible(tx, userId, subjectId);
  const readable = await readableRevision(tx, userId);
  if (bank) {
    const scope = { ...publicPublication, ...bankScope(bank) };
    const chapters = await tx.topic.findMany({
      where: { subjectId, revisions: { some: scope } },
      orderBy: [{ chapterNumber: 'asc' }, { name: 'asc' }],
      select: {
        ...catalogLabel, chapterNumber: true,
        revisions: { where: { AND: [scope, readable] }, select: { id: true, updatedAt: true, type: true, tags: true } },
      },
    });
    return chapters.map(({ revisions, ...topic }) => ({
      ...topic, locked: revisions.length === 0, practiceOptions: practiceOptions(revisions),
      contentVersion: contentVersionFor(revisions),
    }));
  }
  const rows = await tx.topic.findMany({
    where: { subjectId, revisions: { some: publicPublication } },
    orderBy: [{ chapterNumber: 'asc' }, { name: 'asc' }],
    select: {
      ...catalogLabel, chapterNumber: true,
      revisions: { where: { ...publicPublication, AND: readable }, select: { id: true }, take: 1 },
    },
  });
  return rows.map(({ revisions, ...topic }) => ({ ...topic, locked: revisions.length === 0 }));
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
  await validateTopics(tx, filters);
  return tx.questionRevision.count({
    where: practiceFilterWhere(filters, await readableRevision(tx, userId)),
  });
}

export async function practicePool(tx: Prisma.TransactionClient, userId: string, query: PracticePoolQuery, curriculum?: Curriculum) {
  if (curriculum) await curriculum.assertSubjectEligible(tx, userId, query.subjectId);
  const topic = await tx.topic.findFirst({
    where: { id: query.topicId, subjectId: query.subjectId },
    select: { id: true, name: true, chapterNumber: true, subject: { select: catalogLabel } },
  });
  if (!topic) throw new BadRequestException('Choose topics in this subject');
  const readable = await readableRevision(tx, userId);
  const filterInput: LearningFilters = {
    subjectId: query.subjectId, topicIds: [query.topicId], bank: query.bank,
    quizType: query.quizType, subsection: query.subsection,
  };
  const [topicRevisions, rows] = await Promise.all([
    tx.questionRevision.findMany({
      where: { ...publicPublication, ...bankScope(query.bank), topicId: query.topicId, AND: [readable] },
      select: { id: true, updatedAt: true },
    }),
    tx.questionRevision.findMany({
      where: practiceFilterWhere(filterInput, readable),
      orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
      take: 501,
      select: {
        id: true, questionId: true, prompt: true, type: true, tags: true, explanation: true, updatedAt: true,
        image: { select: { id: true, alt: true } },
        explanationImage: { select: { id: true, alt: true } },
        options: { orderBy: { position: 'asc' }, select: { id: true, text: true, isCorrect: true } },
      },
    }),
  ]);
  const topicVersion = contentVersionFor(topicRevisions);
  const sliced = rows.slice(0, 500);
  const version = contentVersionFor(sliced);
  const totalCount = rows.length > 500
    ? await tx.questionRevision.count({ where: practiceFilterWhere(filterInput, readable) })
    : rows.length;
  const topicSummary = { id: topic.id, name: topic.name, chapterNumber: topic.chapterNumber };
  if (query.knownVersion && query.knownVersion === version) {
    return {
      unchanged: true, version, topicVersion, subject: topic.subject, topic: topicSummary,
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
    unchanged: false, version, topicVersion, subject: topic.subject, topic: topicSummary,
    count: sliced.length, totalCount,
    items: sliced.map((r) => ({
      revisionId: r.id, questionId: r.questionId, prompt: r.prompt, type: r.type,
      fillBlank: r.type === 'SINGLE_CHOICE' && r.tags.includes('fill-blank'),
      explanation: r.explanation, image: r.image, explanationImage: r.explanationImage,
      options: r.options, bookmarked: bookmarkedIds.has(r.questionId),
    })),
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
