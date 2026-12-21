import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Curriculum } from './curriculum';
import { Database } from './database';
import { attempts, catalogLabel, reviewAttempts } from './learning-catalog';
import { LearningClock, LearningSessions, sessionStatus } from './learning-sessions';
import { readableRevision, readableSql } from './entitlements';

const pageSize = 20;
const yangonDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Yangon', year: 'numeric', month: '2-digit', day: '2-digit' });
type CollectionFilter = { subjectId?: string; topicId?: string; after?: string };

export function studyStreak(today: string, activity: Iterable<string>) {
  const dates = new Set(activity);
  const date = new Date(today + 'T00:00:00Z');
  const previous = () => date.setUTCDate(date.getUTCDate() - 1);
  const key = () => date.toISOString().slice(0, 10);
  if (!dates.has(key())) previous();
  let count = 0;
  while (dates.has(key())) {
    count++;
    previous();
  }
  return count;
}

function page<T>(rows: T[], cursor: (item: T) => string) {
  const items = rows.slice(0, pageSize);
  return { items, next: rows.length > pageSize ? cursor(items[items.length - 1]!) : null };
}

@Injectable()
export class LearningProgress {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningSessions) private readonly sessions: LearningSessions,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(Curriculum) private readonly curriculum: Curriculum,
  ) {}

  async summary(userId: string) {
    await this.sessions.expire(userId);
    const now = await this.clock.now(this.db);
    const today = yangonDate.format(now);
    const [stats, days, completedSessions] = await Promise.all([
      this.db.$queryRaw<{ answered: number; correct: number; uniqueQuestions: number; lastPracticedAt: Date | null }[]>`
        SELECT count(*)::int AS answered, count(*) FILTER (WHERE "isCorrect")::int AS correct,
          count(DISTINCT "questionId")::int AS "uniqueQuestions", max("answeredAt") AS "lastPracticedAt"
        FROM (${attempts(userId)}) activity
      `,
      this.db.$queryRaw<{ day: string; answered: number; correct: number }[]>`
        SELECT to_char("answeredAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Yangon', 'YYYY-MM-DD') AS day,
          count(*)::int AS answered, count(*) FILTER (WHERE "isCorrect")::int AS correct FROM (${attempts(userId)}) activity GROUP BY day
      `,
      this.db.practiceSession.count({
        where: { userId, completedAt: { not: null }, competitionEventId: null, items: { some: {} } },
      }),
    ]);
    const stat = stats[0]!;
    return { ...stat, completedSessions, incorrect: stat.answered - stat.correct,
      accuracy: stat.answered ? stat.correct / stat.answered : 0,
      todayCorrect: days.find((day) => day.day === today)?.correct ?? 0,
      todayAnswered: days.find((day) => day.day === today)?.answered ?? 0,
      dailyGoal: 10, studyStreak: studyStreak(today, days.map(({ day }) => day)),
    };
  }

  async breakdown(userId: string, by: 'subject' | 'topic') {
    await this.sessions.expire(userId);
    const group = by === 'subject'
      ? Prisma.sql`JOIN "Subject" g ON g.id = activity."subjectId"`
      : Prisma.sql`JOIN "Topic" g ON g.id = activity."topicId"`;
    const rows = await this.db.$queryRaw<{ id: string; name: string; answered: number; correct: number }[]>`
      SELECT g.id, g.name, count(*)::int AS answered, count(*) FILTER (WHERE activity."isCorrect")::int AS correct
      FROM (${attempts(userId)}) activity ${group} GROUP BY g.id, g.name
    `;
    return rows.map((row) => ({ ...row, accuracy: row.correct / row.answered }))
      .sort((a, b) => b.accuracy - a.accuracy || b.answered - a.answered || a.id.localeCompare(b.id));
  }

  async history(userId: string, after?: string) {
    await this.sessions.expire(userId);
    const cursor = after ? await this.db.practiceSession.findFirst({
      where: { id: after, userId, competitionEventId: null }, select: { id: true, createdAt: true },
    }) : null;
    if (after && !cursor) throw new NotFoundException('History cursor not found');
    const rows = await this.db.practiceSession.findMany({
      where: { userId, competitionEventId: null, items: { some: {} }, NOT: { source: 'OFFLINE', completedAt: null }, ...(cursor && { OR: [{ createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { lt: cursor.id } }] }) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: pageSize + 1,
      select: {
        id: true, mode: true, createdAt: true, completedAt: true, deadline: true, score: true, subject: { select: catalogLabel },
        items: { select: { answer: { select: { isCorrect: true } } } },
      },
    });
    return page(rows.map(({ items, deadline, ...session }) => {
      const correct = items.filter(({ answer }) => answer?.isCorrect).length;
      const answered = items.filter(({ answer }) => answer !== null).length;
      const total = items.length;
      const finished = session.completedAt;
      return { ...session, total, answered, correct, status: sessionStatus(session.mode, finished, deadline),
        score: finished ? session.score ?? correct : null, accuracy: finished && total ? correct / total : null,
        durationSeconds: finished ? Math.max(0, Math.floor((finished.getTime() - session.createdAt.getTime()) / 1000)) : null,
      };
    }), ({ id }) => id);
  }

  async bookmark(userId: string, questionId: string) {
    await this.curriculum.assertQuestionEligible(this.db, userId, questionId);
    const readable = await readableRevision(this.db, userId);
    const available = await this.db.question.findFirst({ where: { id: questionId, rankedOnly: false, OR: [
      { publishedRevisionId: { not: null }, publishedRevision: { is: readable } },
      { revisions: { some: { AND: [readable, { practiceItems: { some: { session: { userId } } } }] } } },
    ] }, select: { id: true } });
    if (!available) throw new NotFoundException('Question not found');
    await this.db.questionBookmark.createMany({ data: { userId, questionId }, skipDuplicates: true });
    return { questionId, bookmarked: true };
  }

  async removeBookmark(userId: string, questionId: string) {
    await this.db.questionBookmark.deleteMany({ where: { userId, questionId } });
    return { questionId, bookmarked: false };
  }

  async collection(userId: string, filter: CollectionFilter, review: boolean) {
    if (review) await this.sessions.expire(userId);
    const profile = await this.curriculum.requireProfile(this.db, userId);
    if (filter.subjectId) await this.curriculum.assertSubjectEligible(this.db, userId, filter.subjectId);
    if (filter.topicId) await this.curriculum.assertTopicEligible(this.db, userId, filter.topicId);
    const source = review
      ? Prisma.sql`(${reviewAttempts(userId)}) source`
      : Prisma.sql`(SELECT "questionId", NULL::boolean AS mastered, "createdAt" AS "answeredAt", NULL::uuid AS "topicId"
          FROM "QuestionBookmark" WHERE "userId" = ${userId}::uuid) source`;
    const rows = await this.db.$queryRaw<{
      questionId: string; prompt: string | null; subjectId: string; subjectName: string; topicId: string;
      topicName: string; mastered: boolean | null; updatedAt: Date; available: boolean;
    }[]>`
      SELECT q.id AS "questionId", CASE WHEN ${readableSql(userId, Prisma.sql`q`, Prisma.sql`t`)} THEN r.prompt END AS prompt,
        s.id AS "subjectId", s.name AS "subjectName", t.id AS "topicId", t.name AS "topicName",
        source.mastered, source."answeredAt" AS "updatedAt",
        r.id IS NOT NULL AND ${readableSql(userId, Prisma.sql`q`, Prisma.sql`t`)} AS available
      FROM ${source}
      JOIN "Question" q ON q.id = source."questionId"
      LEFT JOIN "QuestionRevision" r ON r.id = q."publishedRevisionId" AND r.status = 'PUBLISHED'
      JOIN "Topic" t ON t.id = coalesce(r."topicId", source."topicId", q."topicId")
      JOIN "Subject" s ON s.id = t."subjectId"
      WHERE NOT q."rankedOnly"
        AND ${this.curriculum.subjectSqlFor(Prisma.sql`s`, profile)}
        ${filter.subjectId ? Prisma.sql`AND s.id = ${filter.subjectId}::uuid` : Prisma.empty}
        ${filter.topicId ? Prisma.sql`AND t.id = ${filter.topicId}::uuid` : Prisma.empty}
        ${filter.after ? Prisma.sql`AND q.id > ${filter.after}::uuid` : Prisma.empty}
      ORDER BY q.id LIMIT ${pageSize + 1}
    `;
    return page(rows, ({ questionId }) => questionId);
  }
}
