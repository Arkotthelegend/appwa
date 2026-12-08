import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SchoolGrade, SubjectCombination } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { Curriculum } from './curriculum';
import { DailyExamGenerator } from './daily-exam-generator';
import {
  effectiveOccurrenceStatus,
  nextYangonDate,
  yangonWindowForDate,
  type DailyExamLeaderboardQuery,
} from './daily-exam-rules';
import { DailyExamScheduler } from './daily-exam-scheduler';
import { Database } from './database';
import { LearningClock } from './learning-clock';
import { LearningSessions } from './learning-sessions';
import { yangonDay } from './yangon-day';

type RankedDailyRow = {
  userId: string;
  displayName: string;
  subjectCombination: SubjectCombination;
  score: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  durationMs: number;
  rank: number;
  start: number;
  total: number;
};

@Injectable()
export class DailyExamService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(Curriculum) private readonly curriculum: Curriculum,
    @Inject(DailyExamGenerator) private readonly generator: DailyExamGenerator,
    @Inject(DailyExamScheduler) private readonly scheduler: DailyExamScheduler,
    @Inject(LearningSessions) private readonly sessions: LearningSessions,
  ) {}

  async getToday(userId: string) {
    await this.scheduler.maybeRecover();
    const now = await this.clock.now(this.db);
    const eventDate = yangonDay(now);
    const [config, profile, existingEntry] = await Promise.all([
      this.scheduler.ensureDefaultConfig(this.db),
      this.curriculum.resolveProfile(this.db, userId),
      this.db.dailyExamEntry.findUnique({
        where: { eventDate_userId: { eventDate, userId } },
        select: {
          id: true,
          occurrenceId: true,
          examSessionId: true,
          schoolGrade: true,
          subjectCombination: true,
          status: true,
          startedAt: true,
          deadline: true,
          score: true,
          correctCount: true,
          incorrectCount: true,
          unansweredCount: true,
          answeredCount: true,
          durationMs: true,
          verifiedAt: true,
        },
      }),
    ]);

    if (!profile) {
      const window = yangonWindowForDate(
        eventDate,
        config.startMinuteOfDay,
        config.entryWindowSeconds,
        config.durationSeconds,
      );
      return {
        serverNow: now,
        eventDate,
        profileRequired: true,
        enabled: config.enabled,
        grade: null,
        combination: null,
        occurrenceId: null,
        status: config.enabled ? 'PREPARING' : 'UNAVAILABLE',
        startsAt: window.startsAt,
        entryClosesAt: window.entryClosesAt,
        endsAt: window.endsAt,
        durationSeconds: config.durationSeconds,
        questionCount: config.questionCount,
        canEnter: false,
        canResume: false,
        hasParticipated: Boolean(existingEntry),
        activeSessionId: null,
        startedAt: null,
        deadline: null,
        score: null,
        rank: null,
        rankingStatus: null,
        unavailableReason: null,
      };
    }

    let occurrence = await this.db.dailyExamOccurrence.findUnique({
      where: { eventDate_schoolGrade: { eventDate, schoolGrade: profile.schoolGrade } },
    });

    if (!occurrence && config.enabled) {
      const todayWindow = yangonWindowForDate(
        eventDate,
        config.startMinuteOfDay,
        config.entryWindowSeconds,
        config.durationSeconds,
      );
      if (now.getTime() < todayWindow.entryClosesAt.getTime()) {
        occurrence = await this.db.$transaction((tx) =>
          this.generator.prepareGradeOccurrence(tx, eventDate, profile.schoolGrade, config, now),
        );
      }
    }

    const fallbackWindow = yangonWindowForDate(
      eventDate,
      config.startMinuteOfDay,
      config.entryWindowSeconds,
      config.durationSeconds,
    );

    if (!occurrence) {
      return {
        serverNow: now,
        eventDate,
        profileRequired: false,
        enabled: config.enabled,
        grade: profile.schoolGrade,
        combination: profile.subjectCombination,
        occurrenceId: null,
        status: 'UNAVAILABLE',
        startsAt: fallbackWindow.startsAt,
        entryClosesAt: fallbackWindow.entryClosesAt,
        endsAt: fallbackWindow.endsAt,
        durationSeconds: config.durationSeconds,
        questionCount: config.questionCount,
        canEnter: false,
        canResume: false,
        hasParticipated: Boolean(existingEntry),
        activeSessionId: null,
        startedAt: null,
        deadline: null,
        score: null,
        rank: null,
        rankingStatus: null,
        unavailableReason: config.enabled
          ? 'Today’s Daily Exam is not available for this grade.'
          : 'Daily Exam automation is currently paused.',
      };
    }

    // Expire past-deadline active attempt on read so status & score are immediately accurate.
    let entry = existingEntry;
    if (entry && entry.status === 'IN_PROGRESS' && entry.deadline.getTime() <= now.getTime()) {
      await this.sessions.state(userId, entry.examSessionId, 'EXAM');
      entry = await this.db.dailyExamEntry.findUnique({
        where: { eventDate_userId: { eventDate, userId } },
        select: {
          id: true,
          occurrenceId: true,
          examSessionId: true,
          schoolGrade: true,
          subjectCombination: true,
          status: true,
          startedAt: true,
          deadline: true,
          score: true,
          correctCount: true,
          incorrectCount: true,
          unansweredCount: true,
          answeredCount: true,
          durationMs: true,
          verifiedAt: true,
        },
      });
    }

    const effStatus = effectiveOccurrenceStatus(occurrence, now);
    const canResume = Boolean(
      entry &&
        entry.status === 'IN_PROGRESS' &&
        entry.deadline.getTime() > now.getTime() &&
        occurrence.status !== 'CANCELLED',
    );
    const canEnter = Boolean(
      !entry &&
        config.enabled &&
        effStatus === 'OPEN' &&
        now.getTime() >= occurrence.startsAt.getTime() &&
        now.getTime() < occurrence.entryClosesAt.getTime(),
    );

    let rank: number | null = null;
    if (entry && entry.status === 'VERIFIED') {
      rank = await this.rankOf(this.db, entry.occurrenceId, userId);
    }

    const rankingStatus =
      entry?.status === 'VERIFIED'
        ? effStatus === 'COMPLETED'
          ? 'FINAL'
          : 'PROVISIONAL'
        : null;

    return {
      serverNow: now,
      eventDate,
      profileRequired: false,
      enabled: config.enabled,
      grade: profile.schoolGrade,
      combination: profile.subjectCombination,
      occurrenceId: occurrence.id,
      status: effStatus,
      startsAt: occurrence.startsAt,
      entryClosesAt: occurrence.entryClosesAt,
      endsAt: occurrence.endsAt,
      durationSeconds: occurrence.durationSeconds,
      questionCount: occurrence.questionCount,
      canEnter,
      canResume,
      hasParticipated: Boolean(entry),
      activeSessionId: canResume ? entry!.examSessionId : null,
      startedAt: entry?.startedAt ?? null,
      deadline: entry?.deadline ?? null,
      score: entry?.status === 'VERIFIED' ? entry.score : null,
      rank,
      rankingStatus,
      unavailableReason:
        occurrence.status === 'CANCELLED'
          ? occurrence.cancelReason
          : occurrence.status === 'UNAVAILABLE'
            ? occurrence.unavailableReason
            : null,
    };
  }

  async enter(userId: string, displayName: string | undefined) {
    let existingSessionId: string | null = null;

    const createdSessionId = await this.db.$transaction(
      async (tx) => {
        const profile = await this.curriculum.requireProfile(tx, userId);
        if (!profile) {
          throw new ConflictException({
            code: 'PROFILE_REQUIRED',
            message: 'Choose your grade and subject combination first.',
          });
        }

        const now = await this.clock.now(tx);
        const eventDate = yangonDay(now);

        const existingEntry = await tx.dailyExamEntry.findUnique({
          where: { eventDate_userId: { eventDate, userId } },
          select: {
            id: true,
            examSessionId: true,
            status: true,
            deadline: true,
            occurrence: { select: { status: true } },
          },
        });

        if (existingEntry) {
          if (existingEntry.occurrence.status === 'CANCELLED') {
            throw new ConflictException({
              code: 'EVENT_CANCELLED',
              message: 'Today’s Daily Exam was cancelled.',
            });
          }
          if (existingEntry.status === 'IN_PROGRESS' && existingEntry.deadline.getTime() > now.getTime()) {
            existingSessionId = existingEntry.examSessionId;
            return existingEntry.examSessionId;
          }
          throw new ConflictException({
            code: 'ALREADY_PARTICIPATED',
            message: 'You have already used your Daily Exam attempt for today.',
          });
        }

        const config = await this.scheduler.ensureDefaultConfig(tx);
        let occurrence = await tx.dailyExamOccurrence.findUnique({
          where: { eventDate_schoolGrade: { eventDate, schoolGrade: profile.schoolGrade } },
        });

        if (!occurrence && config.enabled) {
          const todayWindow = yangonWindowForDate(
            eventDate,
            config.startMinuteOfDay,
            config.entryWindowSeconds,
            config.durationSeconds,
          );
          if (now.getTime() < todayWindow.entryClosesAt.getTime()) {
            occurrence = await this.generator.prepareGradeOccurrence(tx, eventDate, profile.schoolGrade, config, now);
          }
        }

        if (!occurrence || (!config.enabled && occurrence.status === 'PREPARING')) {
          throw new ConflictException({
            code: 'PAPER_UNAVAILABLE',
            message: 'Today’s Daily Exam is unavailable.',
          });
        }
        if (occurrence.status === 'CANCELLED') {
          throw new ConflictException({
            code: 'EVENT_CANCELLED',
            message: 'Today’s Daily Exam was cancelled.',
          });
        }
        if (occurrence.status === 'UNAVAILABLE' || occurrence.status === 'PREPARING') {
          throw new ConflictException({
            code: 'PAPER_UNAVAILABLE',
            message: occurrence.unavailableReason ?? 'Today’s Daily Exam paper is unavailable for this grade.',
          });
        }
        if (now.getTime() < occurrence.startsAt.getTime()) {
          throw new ConflictException({
            code: 'EXAM_NOT_OPEN',
            message: 'Today’s Daily Exam has not opened yet.',
          });
        }
        if (now.getTime() >= occurrence.entryClosesAt.getTime()) {
          throw new ConflictException({
            code: 'ENTRY_CLOSED',
            message: 'The entry window for today’s Daily Exam has closed.',
          });
        }

        // Preserve the existing one-active-exam rule across ordinary timed exams & competitions.
        const activeOtherExam = await tx.practiceSession.findFirst({
          where: { userId, mode: 'EXAM', completedAt: null, deadline: { gt: now } },
          select: { id: true },
        });
        if (activeOtherExam) {
          throw new ConflictException({
            code: 'ACTIVE_EXAM_EXISTS',
            message: 'Finish your active exam before starting the Daily Exam.',
          });
        }

        const paper = await tx.dailyExamPaper.findUnique({
          where: {
            occurrenceId_subjectCombination: {
              occurrenceId: occurrence.id,
              subjectCombination: profile.subjectCombination,
            },
          },
          include: { items: { orderBy: { position: 'asc' } } },
        });
        if (!paper || paper.items.length !== occurrence.questionCount) {
          throw new ConflictException({
            code: 'PAPER_UNAVAILABLE',
            message: 'Today’s Daily Exam paper is incomplete.',
          });
        }

        const sessionId = randomUUID();
        const deadline = new Date(now.getTime() + occurrence.durationSeconds * 1000);

        await tx.practiceSession.create({
          data: {
            id: sessionId,
            userId,
            subjectId: null,
            dailyExamPaperId: paper.id,
            mode: 'EXAM',
            source: 'ONLINE',
            createdAt: now,
            durationSeconds: occurrence.durationSeconds,
            deadline,
            items: {
              create: paper.items.map(({ revisionId, position }) => ({ revisionId, position })),
            },
          },
        });

        await tx.dailyExamEntry.create({
          data: {
            eventDate,
            occurrenceId: occurrence.id,
            paperId: paper.id,
            userId,
            examSessionId: sessionId,
            schoolGrade: profile.schoolGrade,
            subjectCombination: profile.subjectCombination,
            displayName: displayName?.trim() || 'Reed Learner',
            startedAt: now,
            deadline,
            status: 'IN_PROGRESS',
          },
        });

        return sessionId;
      },
      { isolationLevel: 'ReadCommitted', maxWait: 15_000, timeout: 15_000 },
    ).catch(async (error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const now = await this.clock.now(this.db);
        const eventDate = yangonDay(now);
        const raceEntry = await this.db.dailyExamEntry.findUnique({
          where: { eventDate_userId: { eventDate, userId } },
          select: { examSessionId: true, status: true, deadline: true },
        });
        if (raceEntry && raceEntry.status === 'IN_PROGRESS' && raceEntry.deadline.getTime() > now.getTime()) {
          return raceEntry.examSessionId;
        }
        throw new ConflictException({
          code: 'ALREADY_PARTICIPATED',
          message: 'You have already used your Daily Exam attempt for today.',
        });
      }
      throw error;
    });

    const sessionId = existingSessionId ?? createdSessionId;
    return this.sessions.state(userId, sessionId, 'EXAM');
  }

  async submit(userId: string) {
    const now = await this.clock.now(this.db);
    const eventDate = yangonDay(now);
    const entry = await this.db.dailyExamEntry.findUnique({
      where: { eventDate_userId: { eventDate, userId } },
      select: { examSessionId: true },
    });
    if (!entry) throw new NotFoundException('Daily Exam attempt not found for today');
    return this.sessions.submitExam(userId, entry.examSessionId);
  }

  async getResult(userId: string, requestedDate?: string) {
    await this.scheduler.maybeRecover();
    const now = await this.clock.now(this.db);
    const eventDate = requestedDate ?? yangonDay(now);

    let entry = await this.db.dailyExamEntry.findUnique({
      where: { eventDate_userId: { eventDate, userId } },
      include: { occurrence: true },
    });
    if (!entry) throw new NotFoundException('Daily Exam result not found for this date');

    if (entry.status === 'IN_PROGRESS') {
      await this.sessions.state(userId, entry.examSessionId, 'EXAM');
      entry = await this.db.dailyExamEntry.findUniqueOrThrow({
        where: { eventDate_userId: { eventDate, userId } },
        include: { occurrence: true },
      });
    }

    if (entry.status !== 'VERIFIED') {
      throw new ConflictException({
        code: entry.status === 'INVALIDATED' ? 'ENTRY_INVALIDATED' : 'RESULT_NOT_READY',
        message: entry.status === 'INVALIDATED'
          ? 'This Daily Exam entry was invalidated.'
          : 'Finish your Daily Exam before viewing the result.',
      });
    }

    const effStatus = effectiveOccurrenceStatus(entry.occurrence, now);
    const total = entry.occurrence.questionCount;
    const correct = entry.correctCount ?? 0;
    const incorrect = entry.incorrectCount ?? 0;
    const unanswered = entry.unansweredCount ?? Math.max(0, total - correct - incorrect);
    const rank = await this.rankOf(this.db, entry.occurrenceId, userId);

    return {
      serverNow: now,
      eventDate: entry.eventDate,
      occurrenceId: entry.occurrenceId,
      grade: entry.schoolGrade,
      combination: entry.subjectCombination,
      score: entry.score ?? 0,
      maxScore: total * ((entry.occurrence.scoring as { correct?: number }).correct ?? 1),
      accuracy: total ? correct / total : 0,
      correct,
      incorrect,
      unanswered,
      answered: entry.answeredCount ?? correct + incorrect,
      total,
      durationSeconds: Math.max(0, Math.round((entry.durationMs ?? 0) / 1000)),
      durationMs: entry.durationMs ?? 0,
      rank,
      rankingStatus: effStatus === 'COMPLETED' ? 'FINAL' : 'PROVISIONAL',
      verifiedAt: entry.verifiedAt,
    };
  }

  async getLeaderboard(userId: string, query: DailyExamLeaderboardQuery, includePhotos = false) {
    await this.scheduler.maybeRecover();
    const now = await this.clock.now(this.db);
    const eventDate = query.day ?? yangonDay(now);
    const profile = await this.curriculum.resolveProfile(this.db, userId);
    const grade = query.grade ?? profile?.schoolGrade;

    if (!grade) {
      throw new ConflictException({
        code: 'PROFILE_REQUIRED',
        message: 'Choose your grade and subject combination to view your grade leaderboard.',
      });
    }

    const occurrence = await this.db.dailyExamOccurrence.findUnique({
      where: { eventDate_schoolGrade: { eventDate, schoolGrade: grade } },
    });

    if (!occurrence || occurrence.status === 'CANCELLED') {
      return {
        serverNow: now,
        eventDate,
        grade,
        status: occurrence?.status ?? 'UNAVAILABLE',
        rankingStatus: 'PROVISIONAL' as const,
        rows: [],
        me: null,
        total: 0,
        next: null,
        previous: null,
      };
    }

    const effStatus = effectiveOccurrenceStatus(occurrence, now);
    const { limit, offset, near } = query;

    const rows = await this.db.$queryRaw<RankedDailyRow[]>`
      WITH ranked AS (
        SELECT
          e."userId",
          e."displayName",
          e."subjectCombination",
          e.score,
          e."correctCount",
          e."incorrectCount",
          e."unansweredCount",
          e."durationMs",
          (row_number() OVER (
            ORDER BY e.score DESC, e."correctCount" DESC, e."durationMs" ASC, e."userId" ASC
          ))::int AS rank
        FROM "DailyExamEntry" e
        WHERE e."occurrenceId" = ${occurrence.id}::uuid
          AND e.status = 'VERIFIED'
      ), bounds AS (
        SELECT CASE WHEN ${near === 'true'} THEN greatest(0, coalesce((
          SELECT rank FROM ranked WHERE "userId" = ${userId}::uuid
        ), 1) - ${Math.floor(limit / 2) + 1}::int) ELSE ${offset}::int END AS start
      )
      SELECT ranked.*, bounds.start, (SELECT count(*)::int FROM ranked) AS total
      FROM ranked CROSS JOIN bounds
      WHERE (rank > bounds.start AND rank <= bounds.start + ${limit}) OR "userId" = ${userId}::uuid
      ORDER BY rank
    `;

    const start = rows[0]?.start ?? offset;
    const total = rows[0]?.total ?? 0;
    const page = rows.filter(({ rank }) => rank > start && rank <= start + limit);
    const me = rows.find((row) => row.userId === userId) ?? null;

    const photos = new Map<string, string>();
    if (includePhotos && (page.length || me)) {
      const ids = [...new Set([...page.map((r) => r.userId), ...(me ? [me.userId] : [])])];
      const shared = await this.db.profilePhoto.findMany({
        where: { userId: { in: ids }, rankingThumbnail: { not: null } },
        select: { userId: true, rankingThumbnail: true },
      });
      for (const { userId: ownerId, rankingThumbnail } of shared) {
        if (rankingThumbnail) photos.set(ownerId, Buffer.from(rankingThumbnail).toString('base64'));
      }
    }

    const present = (row: RankedDailyRow) => ({
      displayName: row.displayName,
      combination: row.subjectCombination,
      rank: row.rank,
      score: row.score,
      correct: row.correctCount,
      durationSeconds: Math.max(0, Math.round(row.durationMs / 1000)),
      durationMs: row.durationMs,
      isMe: row.userId === userId,
      photoThumbnail: photos.get(row.userId) ?? null,
    });

    return {
      serverNow: now,
      eventDate,
      grade,
      status: effStatus,
      rankingStatus: effStatus === 'COMPLETED' ? ('FINAL' as const) : ('PROVISIONAL' as const),
      rows: page.map(present),
      me: me ? present(me) : null,
      total,
      next: start + limit < total && start + limit <= 5000 ? start + limit : null,
      previous: start > 0 ? Math.min(5000, Math.max(0, start - limit)) : null,
    };
  }

  async getHistory(userId: string, limit: number, offset: number) {
    const entries = await this.db.dailyExamEntry.findMany({
      where: { userId, status: { in: ['VERIFIED', 'INVALIDATED'] } },
      orderBy: { eventDate: 'desc' },
      skip: offset,
      take: limit + 1,
      include: { occurrence: { select: { status: true, questionCount: true, scoring: true, startsAt: true, entryClosesAt: true, endsAt: true } } },
    });

    const items = entries.slice(0, limit);
    const now = await this.clock.now(this.db);

    const enriched = await Promise.all(
      items.map(async (entry) => {
        const effStatus = effectiveOccurrenceStatus(entry.occurrence, now);
        const rank = entry.status === 'VERIFIED' ? await this.rankOf(this.db, entry.occurrenceId, userId) : null;
        return {
          eventDate: entry.eventDate,
          occurrenceId: entry.occurrenceId,
          grade: entry.schoolGrade,
          combination: entry.subjectCombination,
          status: entry.status,
          score: entry.score,
          maxScore: entry.occurrence.questionCount * ((entry.occurrence.scoring as { correct?: number }).correct ?? 1),
          correct: entry.correctCount,
          total: entry.occurrence.questionCount,
          durationSeconds: entry.durationMs !== null ? Math.max(0, Math.round(entry.durationMs / 1000)) : null,
          rank,
          rankingStatus: entry.occurrence.status === 'COMPLETED' || effStatus === 'COMPLETED' ? 'FINAL' : 'PROVISIONAL',
        };
      }),
    );

    return {
      items: enriched,
      next: entries.length > limit ? offset + limit : null,
    };
  }

  private async rankOf(tx: Prisma.TransactionClient, occurrenceId: string, userId: string): Promise<number | null> {
    const rows = await tx.$queryRaw<{ rank: number }[]>`
      WITH me AS (
        SELECT score, "correctCount", "durationMs", "userId"
        FROM "DailyExamEntry"
        WHERE "occurrenceId" = ${occurrenceId}::uuid
          AND "userId" = ${userId}::uuid
          AND status = 'VERIFIED'
      )
      SELECT (1 + (
        SELECT count(*)::int
        FROM "DailyExamEntry" other, me
        WHERE other."occurrenceId" = ${occurrenceId}::uuid
          AND other.status = 'VERIFIED'
          AND (
            other.score > me.score
            OR (other.score = me.score AND other."correctCount" > me."correctCount")
            OR (other.score = me.score AND other."correctCount" = me."correctCount" AND other."durationMs" < me."durationMs")
            OR (other.score = me.score AND other."correctCount" = me."correctCount" AND other."durationMs" = me."durationMs" AND other."userId" < me."userId")
          )
      ))::int AS rank
      FROM me
    `;
    return rows[0]?.rank ?? null;
  }
}
