import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type DailyExamConfiguration,
  type DailyExamOccurrence,
  Prisma,
  type SchoolGrade,
  type SubjectCombination,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { examSubmitInput } from './contracts';
import { Curriculum } from './curriculum';
import { DailyExamGenerator } from './daily-exam-generator';
import {
  DAILY_EXAM_SUBMIT_GRACE_MS,
  dailyLeaderboardReleasesAt,
  effectiveOccurrenceStatus,
  isDailyLeaderboardReleased,
  resolveDefaultLeaderboardDates,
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
};

type RankedDailyRowWithBounds = RankedDailyRow & {
  start: number;
  total: number;
};

type CachedPaperItem = {
  position: number;
  revisionId: string;
  revision: {
    id: string;
    questionId: string;
    prompt: string;
    type: string;
    image: { id: string; alt: string } | null;
    options: { id: string; text: string }[];
  };
};

type CachedGradePapers = {
  occurrence: DailyExamOccurrence;
  papers: Record<SubjectCombination, { paperId: string; items: CachedPaperItem[] }>;
  expiresAt: number;
};

const CONFIG_CACHE_TTL_MS = 30_000;
const PAPER_CACHE_TTL_MS = 10 * 60_000;
const PAPER_CACHE_MAX = 12;
const LEADERBOARD_CACHE_TTL_MS = 30 * 60_000;
const LEADERBOARD_CACHE_MAX = 15;

const FROZEN_OCCURRENCE_STATUSES = new Set([
  'SCHEDULED',
  'OPEN',
  'ENTRY_CLOSED',
  'FINALIZING',
  'COMPLETED',
]);

@Injectable()
export class DailyExamService {
  private configCache: { value: DailyExamConfiguration; expiresAt: number } | null = null;
  private readonly paperCache = new Map<string, CachedGradePapers>();
  private readonly leaderboardCache = new Map<string, { rows: RankedDailyRow[]; expiresAt: number }>();

  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(Curriculum) private readonly curriculum: Curriculum,
    @Inject(DailyExamGenerator) private readonly generator: DailyExamGenerator,
    @Inject(DailyExamScheduler) private readonly scheduler: DailyExamScheduler,
    @Inject(LearningSessions) private readonly sessions: LearningSessions,
  ) {
    this.scheduler.registerOnTick(() => this.clearCaches());
  }

  clearCaches() {
    this.configCache = null;
    this.paperCache.clear();
    this.leaderboardCache.clear();
  }

  invalidateOccurrenceCache(occurrenceId?: string) {
    if (!occurrenceId) {
      this.paperCache.clear();
      this.leaderboardCache.clear();
      return;
    }
    this.leaderboardCache.delete(occurrenceId);
    for (const [key, entry] of this.paperCache) {
      if (entry.occurrence.id === occurrenceId) {
        this.paperCache.delete(key);
      }
    }
  }

  private async getCachedConfig(): Promise<DailyExamConfiguration> {
    const nowMs = Date.now();
    if (this.configCache && this.configCache.expiresAt > nowMs) {
      return this.configCache.value;
    }
    const config = await this.scheduler.ensureDefaultConfig(this.db);
    this.configCache = { value: config, expiresAt: nowMs + CONFIG_CACHE_TTL_MS };
    return config;
  }

  private async loadGradePapersFromDb(
    tx: Prisma.TransactionClient,
    occurrence: DailyExamOccurrence,
  ): Promise<CachedGradePapers | null> {
    if (!FROZEN_OCCURRENCE_STATUSES.has(occurrence.status)) return null;
    const papers = await tx.dailyExamPaper.findMany({
      where: { occurrenceId: occurrence.id },
      include: {
        items: {
          orderBy: { position: 'asc' },
          select: {
            position: true,
            revisionId: true,
            revision: {
              select: {
                id: true,
                questionId: true,
                prompt: true,
                type: true,
                image: { select: { id: true, alt: true } },
                options: { orderBy: { position: 'asc' }, select: { id: true, text: true } },
              },
            },
          },
        },
      },
    });
    const bio = papers.find((p) => p.subjectCombination === 'BIO');
    const eco = papers.find((p) => p.subjectCombination === 'ECO');
    if (
      !bio ||
      !eco ||
      bio.items.length !== occurrence.questionCount ||
      eco.items.length !== occurrence.questionCount
    ) {
      return null;
    }
    const entry: CachedGradePapers = {
      occurrence,
      papers: {
        BIO: {
          paperId: bio.id,
          items: bio.items.map(({ position, revisionId, revision }) => ({
            position,
            revisionId,
            revision,
          })),
        },
        ECO: {
          paperId: eco.id,
          items: eco.items.map(({ position, revisionId, revision }) => ({
            position,
            revisionId,
            revision,
          })),
        },
      },
      expiresAt: Date.now() + PAPER_CACHE_TTL_MS,
    };
    const cacheKey = `${occurrence.eventDate}:${occurrence.schoolGrade}`;
    if (!this.paperCache.has(cacheKey) && this.paperCache.size >= PAPER_CACHE_MAX) {
      const oldest = this.paperCache.keys().next().value;
      if (oldest !== undefined) this.paperCache.delete(oldest);
    }
    this.paperCache.set(cacheKey, entry);
    return entry;
  }

  private getCachedGradePapers(eventDate: string, schoolGrade: SchoolGrade): CachedGradePapers | null {
    const cacheKey = `${eventDate}:${schoolGrade}`;
    const cached = this.paperCache.get(cacheKey);
    if (!cached) return null;
    if (cached.expiresAt <= Date.now()) {
      this.paperCache.delete(cacheKey);
      return null;
    }
    return cached;
  }

  private async getFinalizedLeaderboard(occurrenceId: string): Promise<RankedDailyRow[]> {
    const nowMs = Date.now();
    const cached = this.leaderboardCache.get(occurrenceId);
    if (cached && cached.expiresAt > nowMs) {
      return cached.rows;
    }
    const rows = await this.db.$queryRaw<RankedDailyRow[]>`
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
      WHERE e."occurrenceId" = ${occurrenceId}::uuid
        AND e.status = 'VERIFIED'
      ORDER BY rank
    `;
    if (!this.leaderboardCache.has(occurrenceId) && this.leaderboardCache.size >= LEADERBOARD_CACHE_MAX) {
      const oldest = this.leaderboardCache.keys().next().value;
      if (oldest !== undefined) this.leaderboardCache.delete(oldest);
    }
    this.leaderboardCache.set(occurrenceId, { rows, expiresAt: nowMs + LEADERBOARD_CACHE_TTL_MS });
    return rows;
  }

  private async maybeRecoverIfOverdue(
    occurrence: { status: string; endsAt: Date } | null | undefined,
    now: Date,
  ): Promise<boolean> {
    if (
      occurrence &&
      occurrence.status !== 'COMPLETED' &&
      occurrence.status !== 'CANCELLED' &&
      occurrence.status !== 'UNAVAILABLE' &&
      now.getTime() >= occurrence.endsAt.getTime() + DAILY_EXAM_SUBMIT_GRACE_MS
    ) {
      await this.scheduler.maybeRecover();
      return true;
    }
    return false;
  }

  private async resolveRank(
    occurrenceId: string,
    effectiveStatus: string,
    userId: string,
  ): Promise<number | null> {
    if (effectiveStatus === 'COMPLETED') {
      const rows = await this.getFinalizedLeaderboard(occurrenceId);
      return rows.find((row) => row.userId === userId)?.rank ?? null;
    }
    return this.rankOf(this.db, occurrenceId, userId);
  }

  async getToday(userId: string) {
    const now = await this.clock.now(this.db);
    const eventDate = yangonDay(now);
    const [config, profile, existingEntry] = await Promise.all([
      this.getCachedConfig(),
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

    const fallbackWindow = yangonWindowForDate(
      eventDate,
      config.startMinuteOfDay,
      config.entryWindowSeconds,
      config.durationSeconds,
    );
    const fallbackReleasesAt = dailyLeaderboardReleasesAt(eventDate, fallbackWindow.endsAt);

    if (!profile) {
      return {
        serverNow: now,
        eventDate,
        profileRequired: true,
        enabled: config.enabled,
        grade: null,
        combination: null,
        occurrenceId: null,
        status: config.enabled ? 'PREPARING' : 'UNAVAILABLE',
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
        leaderboardReady: isDailyLeaderboardReleased(eventDate, now, fallbackWindow.endsAt),
        leaderboardReleasesAt: fallbackReleasesAt,
        unavailableReason: null,
      };
    }

    const cachedPaper = this.getCachedGradePapers(eventDate, profile.schoolGrade);
    let occurrence =
      cachedPaper?.occurrence ??
      (await this.db.dailyExamOccurrence.findUnique({
        where: { eventDate_schoolGrade: { eventDate, schoolGrade: profile.schoolGrade } },
      }));

    if (!occurrence && config.enabled && now.getTime() < fallbackWindow.entryClosesAt.getTime()) {
      occurrence = await this.db.$transaction((tx) =>
        this.generator.prepareGradeOccurrence(tx, eventDate, profile.schoolGrade, config, now),
      );
    }

    if (await this.maybeRecoverIfOverdue(occurrence, now)) {
      occurrence = await this.db.dailyExamOccurrence.findUnique({
        where: { eventDate_schoolGrade: { eventDate, schoolGrade: profile.schoolGrade } },
      });
      if (occurrence && cachedPaper && occurrence.status !== cachedPaper.occurrence.status) {
        this.paperCache.delete(`${eventDate}:${profile.schoolGrade}`);
      }
    }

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
        leaderboardReady: false,
        leaderboardReleasesAt: fallbackReleasesAt,
        unavailableReason: config.enabled
          ? 'Today’s Daily Exam is not available for this grade.'
          : 'Daily Exam automation is currently paused.',
      };
    }

    // Expire past-deadline (+ 45s transit grace) active attempt on read.
    let entry = existingEntry;
    if (
      entry &&
      entry.status === 'IN_PROGRESS' &&
      now.getTime() > entry.deadline.getTime() + DAILY_EXAM_SUBMIT_GRACE_MS
    ) {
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

    const releasesAt = dailyLeaderboardReleasesAt(occurrence.eventDate, occurrence.endsAt);
    const leaderboardReady = isDailyLeaderboardReleased(occurrence.eventDate, now, occurrence.endsAt);
    const rank =
      leaderboardReady && entry?.status === 'VERIFIED'
        ? await this.resolveRank(entry.occurrenceId, effStatus, userId)
        : null;
    const rankingStatus =
      entry?.status === 'VERIFIED'
        ? leaderboardReady && effStatus === 'COMPLETED'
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
      leaderboardReady,
      leaderboardReleasesAt: releasesAt,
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
    const cachedConfig = await this.getCachedConfig();

    const created = await this.db
      .$transaction(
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
              return null;
            }
            throw new ConflictException({
              code: 'ALREADY_PARTICIPATED',
              message: 'You have already used your Daily Exam attempt for today.',
            });
          }

          const cachedGrade = this.getCachedGradePapers(eventDate, profile.schoolGrade);
          let gradePapers = cachedGrade;
          let occurrence =
            cachedGrade?.occurrence ??
            (await tx.dailyExamOccurrence.findUnique({
              where: { eventDate_schoolGrade: { eventDate, schoolGrade: profile.schoolGrade } },
            }));

          if (!occurrence && cachedConfig.enabled) {
            const todayWindow = yangonWindowForDate(
              eventDate,
              cachedConfig.startMinuteOfDay,
              cachedConfig.entryWindowSeconds,
              cachedConfig.durationSeconds,
            );
            if (now.getTime() < todayWindow.entryClosesAt.getTime()) {
              occurrence = await this.generator.prepareGradeOccurrence(
                tx,
                eventDate,
                profile.schoolGrade,
                cachedConfig,
                now,
              );
            }
          }

          if (!occurrence || (!cachedConfig.enabled && occurrence.status === 'PREPARING')) {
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

          if (!gradePapers || gradePapers.occurrence.id !== occurrence.id) {
            gradePapers = await this.loadGradePapersFromDb(tx, occurrence);
          }
          const paper = gradePapers?.papers[profile.subjectCombination];
          if (!paper || paper.items.length !== occurrence.questionCount) {
            throw new ConflictException({
              code: 'PAPER_UNAVAILABLE',
              message: 'Today’s Daily Exam paper is incomplete.',
            });
          }

          const sessionId = randomUUID();
          const deadline = new Date(now.getTime() + occurrence.durationSeconds * 1000);

          const session = await tx.practiceSession.create({
            data: {
              id: sessionId,
              userId,
              subjectId: null,
              dailyExamPaperId: paper.paperId,
              mode: 'EXAM',
              source: 'ONLINE',
              createdAt: now,
              durationSeconds: occurrence.durationSeconds,
              deadline,
              items: {
                create: paper.items.map(({ revisionId, position }) => ({ revisionId, position })),
              },
            },
            select: {
              id: true,
              items: {
                orderBy: { position: 'asc' },
                select: { id: true, position: true, revisionId: true },
              },
            },
          });

          await tx.dailyExamEntry.create({
            data: {
              eventDate,
              occurrenceId: occurrence.id,
              paperId: paper.paperId,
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

          const revisionById = new Map(paper.items.map((item) => [item.revisionId, item.revision]));
          return {
            id: session.id,
            mode: 'EXAM' as const,
            subject: null,
            subjectId: null,
            createdAt: now,
            deadline,
            durationSeconds: occurrence.durationSeconds,
            completedAt: null,
            serverNow: now,
            competitionEventId: null,
            dailyExamPaperId: paper.paperId,
            dailyExamOccurrenceId: occurrence.id,
            status: 'ACTIVE' as const,
            items: session.items.map((row) => ({
              id: row.id,
              position: row.position,
              visited: false,
              marked: false,
              selectedIds: [] as string[],
              bookmarked: false,
              revision: revisionById.get(row.revisionId)!,
              feedback: null,
            })),
            result: null,
            accessLocked: false,
            retryQuestionCount: 0,
          };
        },
        { isolationLevel: 'ReadCommitted', maxWait: 15_000, timeout: 15_000 },
      )
      .catch(async (error: unknown) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          const now = await this.clock.now(this.db);
          const eventDate = yangonDay(now);
          const raceEntry = await this.db.dailyExamEntry.findUnique({
            where: { eventDate_userId: { eventDate, userId } },
            select: { examSessionId: true, status: true, deadline: true },
          });
          if (raceEntry && raceEntry.status === 'IN_PROGRESS' && raceEntry.deadline.getTime() > now.getTime()) {
            existingSessionId = raceEntry.examSessionId;
            return null;
          }
          throw new ConflictException({
            code: 'ALREADY_PARTICIPATED',
            message: 'You have already used your Daily Exam attempt for today.',
          });
        }
        throw error;
      });

    if (created) return created;
    return this.sessions.state(userId, existingSessionId!, 'EXAM');
  }

  async submit(
    userId: string,
    expected?: z.infer<typeof examSubmitInput>['expectedAnswers'],
    answers?: z.infer<typeof examSubmitInput>['answers'],
  ) {
    const now = await this.clock.now(this.db);
    const eventDate = yangonDay(now);
    const entry = await this.db.dailyExamEntry.findUnique({
      where: { eventDate_userId: { eventDate, userId } },
      select: { examSessionId: true },
    });
    if (!entry) throw new NotFoundException('Daily Exam attempt not found for today');
    return this.sessions.submitExam(userId, entry.examSessionId, expected, answers);
  }

  async getResult(userId: string, requestedDate?: string) {
    const now = await this.clock.now(this.db);
    const eventDate = requestedDate ?? yangonDay(now);

    let entry = await this.db.dailyExamEntry.findUnique({
      where: { eventDate_userId: { eventDate, userId } },
      include: { occurrence: true },
    });
    if (!entry) throw new NotFoundException('Daily Exam result not found for this date');

    if (await this.maybeRecoverIfOverdue(entry.occurrence, now)) {
      entry = await this.db.dailyExamEntry.findUniqueOrThrow({
        where: { eventDate_userId: { eventDate, userId } },
        include: { occurrence: true },
      });
    }

    if (
      entry.status === 'IN_PROGRESS' &&
      now.getTime() > entry.deadline.getTime() + DAILY_EXAM_SUBMIT_GRACE_MS
    ) {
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
    const releasesAt = dailyLeaderboardReleasesAt(entry.eventDate, entry.occurrence.endsAt);
    const leaderboardReady = isDailyLeaderboardReleased(entry.eventDate, now, entry.occurrence.endsAt);
    const rank = leaderboardReady
      ? await this.resolveRank(entry.occurrenceId, effStatus, userId)
      : null;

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
      rankingStatus: leaderboardReady && effStatus === 'COMPLETED' ? 'FINAL' : 'PROVISIONAL',
      leaderboardReady,
      leaderboardReleasesAt: releasesAt,
      verifiedAt: entry.verifiedAt,
    };
  }

  async getLeaderboard(userId: string, query: DailyExamLeaderboardQuery, includePhotos = false) {
    const now = await this.clock.now(this.db);
    const [config, profile] = await Promise.all([
      this.getCachedConfig(),
      query.grade ? Promise.resolve(null) : this.curriculum.resolveProfile(this.db, userId),
    ]);
    const grade = query.grade ?? profile?.schoolGrade;

    if (!grade) {
      throw new ConflictException({
        code: 'PROFILE_REQUIRED',
        message: 'Choose your grade and subject combination to view your grade leaderboard.',
      });
    }

    let eventDate: string;
    let occurrence: DailyExamOccurrence | null = null;
    if (query.day) {
      eventDate = query.day;
      occurrence = await this.db.dailyExamOccurrence.findUnique({
        where: { eventDate_schoolGrade: { eventDate, schoolGrade: grade } },
      });
    } else {
      const { preferredDate, fallbackDate } = resolveDefaultLeaderboardDates(now, config.startMinuteOfDay);
      if (preferredDate !== fallbackDate) {
        const prev = await this.db.dailyExamOccurrence.findUnique({
          where: { eventDate_schoolGrade: { eventDate: preferredDate, schoolGrade: grade } },
        });
        if (prev && prev.status !== 'UNAVAILABLE') {
          eventDate = preferredDate;
          occurrence = prev;
        } else {
          eventDate = fallbackDate;
          occurrence = await this.db.dailyExamOccurrence.findUnique({
            where: { eventDate_schoolGrade: { eventDate, schoolGrade: grade } },
          });
        }
      } else {
        eventDate = fallbackDate;
        occurrence = await this.db.dailyExamOccurrence.findUnique({
          where: { eventDate_schoolGrade: { eventDate, schoolGrade: grade } },
        });
      }
    }

    if (!occurrence || occurrence.status === 'CANCELLED') {
      return {
        serverNow: now,
        eventDate,
        grade,
        status: occurrence?.status ?? 'UNAVAILABLE',
        rankingStatus: 'PROVISIONAL' as const,
        leaderboardReady: false,
        leaderboardReleasesAt: dailyLeaderboardReleasesAt(eventDate, occurrence?.endsAt),
        rows: [],
        me: null,
        total: 0,
        next: null,
        previous: null,
      };
    }

    if (await this.maybeRecoverIfOverdue(occurrence, now)) {
      occurrence = await this.db.dailyExamOccurrence.findUnique({
        where: { eventDate_schoolGrade: { eventDate, schoolGrade: grade } },
      });
      if (!occurrence) {
        return {
          serverNow: now,
          eventDate,
          grade,
          status: 'UNAVAILABLE',
          rankingStatus: 'PROVISIONAL' as const,
          leaderboardReady: false,
          leaderboardReleasesAt: dailyLeaderboardReleasesAt(eventDate),
          rows: [],
          me: null,
          total: 0,
          next: null,
          previous: null,
        };
      }
    }

    const effStatus = effectiveOccurrenceStatus(occurrence, now);
    const releasesAt = dailyLeaderboardReleasesAt(occurrence.eventDate, occurrence.endsAt);
    const leaderboardReady = isDailyLeaderboardReleased(occurrence.eventDate, now, occurrence.endsAt);

    if (!leaderboardReady) {
      return {
        serverNow: now,
        eventDate,
        grade,
        status: effStatus,
        rankingStatus: 'PROVISIONAL' as const,
        leaderboardReady: false,
        leaderboardReleasesAt: releasesAt,
        rows: [],
        me: null,
        total: 0,
        next: null,
        previous: null,
      };
    }

    const { limit, offset, near } = query;
    let page: RankedDailyRow[];
    let me: RankedDailyRow | null;
    let start: number;
    let total: number;

    if (effStatus === 'COMPLETED') {
      const allRows = await this.getFinalizedLeaderboard(occurrence.id);
      total = allRows.length;
      me = allRows.find((row) => row.userId === userId) ?? null;
      start = near === 'true'
        ? Math.max(0, (me?.rank ?? 1) - Math.floor(limit / 2) - 1)
        : offset;
      page = allRows.slice(start, start + limit);
    } else {
      const rows = await this.db.$queryRaw<RankedDailyRowWithBounds[]>`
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
      start = rows[0]?.start ?? offset;
      total = rows[0]?.total ?? 0;
      page = rows.filter(({ rank }) => rank > start && rank <= start + limit);
      me = rows.find((row) => row.userId === userId) ?? null;
    }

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
      leaderboardReady: true,
      leaderboardReleasesAt: releasesAt,
      rows: page.map(present),
      me: me ? present(me) : null,
      total,
      next: start + limit < total && start + limit <= 5000 ? start + limit : null,
      previous: start > 0 ? Math.min(5000, Math.max(0, start - limit)) : null,
    };
  }

  async getHistory(userId: string, limit: number, offset: number) {
    const [entries, now] = await Promise.all([
      this.db.dailyExamEntry.findMany({
        where: { userId, status: { in: ['VERIFIED', 'INVALIDATED'] } },
        orderBy: { eventDate: 'desc' },
        skip: offset,
        take: limit + 1,
        include: {
          occurrence: {
            select: {
              status: true,
              questionCount: true,
              scoring: true,
              startsAt: true,
              entryClosesAt: true,
              endsAt: true,
            },
          },
        },
      }),
      this.clock.now(this.db),
    ]);

    const items = entries.slice(0, limit);
    const ranks = new Map<string, number | null>();
    const uncachedOccurrenceIds: string[] = [];

    for (const entry of items) {
      if (entry.status !== 'VERIFIED') continue;
      if (!isDailyLeaderboardReleased(entry.eventDate, now, entry.occurrence.endsAt)) {
        ranks.set(entry.occurrenceId, null);
        continue;
      }
      const cached = this.leaderboardCache.get(entry.occurrenceId);
      if (cached && cached.expiresAt > Date.now()) {
        ranks.set(entry.occurrenceId, cached.rows.find((row) => row.userId === userId)?.rank ?? null);
      } else if (!uncachedOccurrenceIds.includes(entry.occurrenceId)) {
        uncachedOccurrenceIds.push(entry.occurrenceId);
      }
    }

    if (uncachedOccurrenceIds.length > 0) {
      const queried = await this.db.$queryRaw<{ occurrenceId: string; rank: number }[]>`
        WITH ranked AS (
          SELECT
            e."occurrenceId",
            e."userId",
            (row_number() OVER (
              PARTITION BY e."occurrenceId"
              ORDER BY e.score DESC, e."correctCount" DESC, e."durationMs" ASC, e."userId" ASC
            ))::int AS rank
          FROM "DailyExamEntry" e
          WHERE e."occurrenceId" IN (${Prisma.join(uncachedOccurrenceIds.map((occId) => Prisma.sql`${occId}::uuid`))})
            AND e.status = 'VERIFIED'
        )
        SELECT "occurrenceId", rank
        FROM ranked
        WHERE "userId" = ${userId}::uuid
      `;
      for (const row of queried) {
        ranks.set(row.occurrenceId, row.rank);
      }
    }

    const enriched = items.map((entry) => {
      const effStatus = effectiveOccurrenceStatus(entry.occurrence, now);
      const released = isDailyLeaderboardReleased(entry.eventDate, now, entry.occurrence.endsAt);
      const isFinal = released && (entry.occurrence.status === 'COMPLETED' || effStatus === 'COMPLETED');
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
        rank: entry.status === 'VERIFIED' && released ? (ranks.get(entry.occurrenceId) ?? null) : null,
        rankingStatus: isFinal ? 'FINAL' : 'PROVISIONAL',
      };
    });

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
