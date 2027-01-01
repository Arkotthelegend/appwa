import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ENV, type Environment } from './config';
import { SCHOOL_GRADES } from './curriculum';
import { DailyExamGenerator } from './daily-exam-generator';
import {
  DAILY_EXAM_SUBMIT_GRACE_MS,
  DEFAULT_DAILY_EXAM_CONFIG,
  nextDailyExamCheckpoint,
  nextYangonDate,
  yangonWindowForDate,
  type DailyExamCheckpoint,
} from './daily-exam-rules';
import { Database } from './database';
import { LearningClock } from './learning-clock';
import { LearningSessions } from './learning-sessions';
import { yangonDay } from './yangon-day';

export type SchedulerTrigger = 'SCHEDULER' | 'MANUAL' | 'REQUEST_RECOVERY';

export const STARTUP_TICK_DELAY_MS = 5_000;
export const MAX_TIMER_DELAY_MS = 30 * 60_000;
export const RETRY_ON_ERROR_DELAY_MS = 60_000;
export const EARLY_WAKE_TOLERANCE_MS = 250;

@Injectable()
export class DailyExamScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(DailyExamScheduler.name);
  private lastRecoveryAt = 0;
  private recoveryInFlight: Promise<unknown> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private scheduleGeneration = 0;
  private inProcessRunning = false;
  private lastScheduledCheckpointMs = 0;
  private readonly tickListeners = new Set<() => void>();

  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(DailyExamGenerator) private readonly generator: DailyExamGenerator,
    @Inject(LearningSessions) private readonly sessions: LearningSessions,
    @Inject(ENV) private readonly env: Environment,
  ) {}

  registerOnTick(listener: () => void): () => void {
    this.tickListeners.add(listener);
    return () => {
      this.tickListeners.delete(listener);
    };
  }

  onApplicationBootstrap() {
    if (!this.env.DAILY_EXAM_IN_PROCESS_SCHEDULER) {
      this.logger.log('Daily exam in-process scheduler disabled.');
      return;
    }
    this.stopped = false;
    this.scheduleGeneration += 1;
    const generation = this.scheduleGeneration;
    this.logger.log('Daily exam in-process scheduler active.');
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.runScheduledTick('STARTUP').then(() => this.planNextTick(generation));
    }, STARTUP_TICK_DELAY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    this.stopped = true;
    this.scheduleGeneration += 1;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  reschedule() {
    if (this.stopped || !this.env.DAILY_EXAM_IN_PROCESS_SCHEDULER) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.lastScheduledCheckpointMs = 0;
    this.scheduleGeneration += 1;
    void this.planNextTick(this.scheduleGeneration);
  }

  private scheduleRetry(generation: number) {
    if (this.stopped || generation !== this.scheduleGeneration) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.planNextTick(generation);
    }, RETRY_ON_ERROR_DELAY_MS);
    this.timer.unref?.();
  }

  private async planNextTick(generation: number): Promise<void> {
    if (this.stopped || generation !== this.scheduleGeneration) return;
    try {
      const now = await this.clock.now(this.db);
      if (this.stopped || generation !== this.scheduleGeneration) return;

      const config = await this.ensureDefaultConfig(this.db);
      if (this.stopped || generation !== this.scheduleGeneration) return;

      const anchor = new Date(Math.max(now.getTime(), this.lastScheduledCheckpointMs));
      const checkpoint = nextDailyExamCheckpoint(anchor, config);
      const remainingMs = Math.max(1_000, checkpoint.at.getTime() - now.getTime());

      if (remainingMs > MAX_TIMER_DELAY_MS) {
        this.timer = setTimeout(() => {
          this.timer = null;
          void this.planNextTick(generation);
        }, MAX_TIMER_DELAY_MS);
        this.timer.unref?.();
        return;
      }

      this.logger.log(
        `Scheduled Daily Exam checkpoint ${checkpoint.label} (${checkpoint.eventDate}) at ${checkpoint.at.toISOString()}`,
      );
      this.timer = setTimeout(() => {
        this.timer = null;
        void this.executeCheckpoint(generation, checkpoint);
      }, remainingMs);
      this.timer.unref?.();
    } catch (error) {
      this.logger.warn(
        'Daily exam scheduler planning failed: ' + (error instanceof Error ? error.message : 'Unknown error'),
      );
      this.scheduleRetry(generation);
    }
  }

  private async executeCheckpoint(generation: number, checkpoint: DailyExamCheckpoint): Promise<void> {
    if (this.stopped || generation !== this.scheduleGeneration) return;
    try {
      const now = await this.clock.now(this.db);
      if (this.stopped || generation !== this.scheduleGeneration) return;

      if (now.getTime() + EARLY_WAKE_TOLERANCE_MS < checkpoint.at.getTime()) {
        await this.planNextTick(generation);
        return;
      }

      this.lastScheduledCheckpointMs = Math.max(this.lastScheduledCheckpointMs, checkpoint.at.getTime());
      await this.runScheduledTick(checkpoint.label);
      await this.planNextTick(generation);
    } catch (error) {
      this.logger.warn(
        `Daily exam checkpoint ${checkpoint.label} failed: ` + (error instanceof Error ? error.message : 'Unknown error'),
      );
      this.scheduleRetry(generation);
    }
  }

  private async runScheduledTick(reason: string): Promise<void> {
    if (this.inProcessRunning) return;
    this.inProcessRunning = true;
    try {
      this.logger.log(`Running Daily Exam scheduler tick (${reason}).`);
      await this.tick('SCHEDULER');
    } catch (error) {
      this.logger.warn(
        `Daily exam scheduled tick (${reason}) failed: ` + (error instanceof Error ? error.message : 'Unknown error'),
      );
    } finally {
      this.inProcessRunning = false;
    }
  }

  async ensureDefaultConfig(tx: Prisma.TransactionClient) {
    const existing = await tx.dailyExamConfiguration.findUnique({ where: { id: 'default' } });
    if (existing) return existing;
    return tx.dailyExamConfiguration.create({ data: DEFAULT_DAILY_EXAM_CONFIG });
  }

  async maybeRecover() {
    const nowMs = Date.now();
    if (this.recoveryInFlight) return this.recoveryInFlight;
    if (nowMs - this.lastRecoveryAt < 5_000) return null;
    this.lastRecoveryAt = nowMs;
    this.recoveryInFlight = this.tick('REQUEST_RECOVERY')
      .catch((error: unknown) => {
        this.logger.warn(
          'Daily exam recovery tick failed: ' + (error instanceof Error ? error.message : 'Unknown error'),
        );
        return null;
      })
      .finally(() => {
        this.recoveryInFlight = null;
      });
    return this.recoveryInFlight;
  }

  async tick(trigger: SchedulerTrigger = 'SCHEDULER') {
    const now = await this.clock.now(this.db);
    const today = yangonDay(now);

    const lockedResult = await this.db.$transaction(
      async (tx) => {
        const lockRows = await tx.$queryRaw<{ locked: boolean }[]>`
          SELECT pg_try_advisory_xact_lock(hashtext('reed_daily_exam_scheduler')) AS locked
        `;
        if (!lockRows[0]?.locked) {
          return { skipped: true as const, reason: 'LOCKED' as const };
        }

        const config = await this.ensureDefaultConfig(tx);
        const preparedToday: string[] = [];
        const preparedTomorrow: string[] = [];

        if (config.enabled) {
          for (const grade of SCHOOL_GRADES) {
            const occ = await tx.dailyExamOccurrence.findUnique({
              where: { eventDate_schoolGrade: { eventDate: today, schoolGrade: grade } },
              select: { status: true, startsAt: true },
            });
            const todayWindow = yangonWindowForDate(
              today,
              config.startMinuteOfDay,
              config.entryWindowSeconds,
              config.durationSeconds,
            );
            const canPrepareToday =
              !occ ||
              ((occ.status === 'PREPARING' || occ.status === 'UNAVAILABLE') &&
                now.getTime() < todayWindow.startsAt.getTime());
            if (canPrepareToday) {
              const res = await this.generator.prepareGradeOccurrence(tx, today, grade, config, now);
              preparedToday.push(`${grade}:${res.status}`);
            }
          }

          const todayWindow = yangonWindowForDate(
            today,
            config.startMinuteOfDay,
            config.entryWindowSeconds,
            config.durationSeconds,
          );
          if (now.getTime() >= todayWindow.endsAt.getTime()) {
            const tomorrow = nextYangonDate(today, 1);
            for (const grade of SCHOOL_GRADES) {
              const res = await this.generator.prepareGradeOccurrence(tx, tomorrow, grade, config, now);
              preparedTomorrow.push(`${grade}:${res.status}`);
            }
          }
        }

        const graceCutoff = new Date(now.getTime() - DAILY_EXAM_SUBMIT_GRACE_MS);
        const dueOccurrences = await tx.dailyExamOccurrence.findMany({
          where: {
            endsAt: { lte: graceCutoff },
            status: { in: ['SCHEDULED', 'OPEN', 'ENTRY_CLOSED', 'FINALIZING'] },
          },
          orderBy: [{ endsAt: 'asc' }, { schoolGrade: 'asc' }],
          select: { id: true, eventDate: true, schoolGrade: true, status: true },
        });

        for (const occ of dueOccurrences) {
          if (occ.status !== 'FINALIZING') {
            await tx.dailyExamOccurrence.update({
              where: { id: occ.id },
              data: { status: 'FINALIZING' },
            });
          }
        }

        return {
          skipped: false as const,
          configEnabled: config.enabled,
          preparedToday,
          preparedTomorrow,
          dueOccurrences,
        };
      },
      { isolationLevel: 'ReadCommitted', maxWait: 10_000, timeout: 30_000 },
    );

    if (lockedResult.skipped) return lockedResult;

    const finalizedOccurrences: string[] = [];
    let expiredEntriesCount = 0;

    try {
      for (const occ of lockedResult.dueOccurrences) {
        let remaining = 0;
        do {
          const pending = await this.db.dailyExamEntry.findMany({
            where: { occurrenceId: occ.id, status: 'IN_PROGRESS' },
            take: 50,
            select: { userId: true, examSessionId: true },
          });
          if (!pending.length) break;

          for (const entry of pending) {
            await this.sessions.state(entry.userId, entry.examSessionId, 'EXAM');
            expiredEntriesCount += 1;
          }

          remaining = await this.db.dailyExamEntry.count({
            where: { occurrenceId: occ.id, status: 'IN_PROGRESS' },
          });
        } while (remaining > 0);

        const finalizedNow = await this.clock.now(this.db);
        await this.db.dailyExamOccurrence.updateMany({
          where: {
            id: occ.id,
            status: { in: ['SCHEDULED', 'OPEN', 'ENTRY_CLOSED', 'FINALIZING'] },
          },
          data: { status: 'COMPLETED', finalizedAt: finalizedNow },
        });
        finalizedOccurrences.push(`${occ.eventDate}:${occ.schoolGrade}`);
      }

      const summary = {
        configEnabled: lockedResult.configEnabled,
        preparedToday: lockedResult.preparedToday,
        preparedTomorrow: lockedResult.preparedTomorrow,
        expiredEntriesCount,
        finalizedOccurrences,
      };

      await this.db.dailyExamSchedulerRun.create({
        data: {
          trigger,
          startedAt: now,
          finishedAt: await this.clock.now(this.db),
          status: 'SUCCEEDED',
          eventDate: today,
          summary: summary as Prisma.InputJsonValue,
        },
      });

      const mutated =
        lockedResult.preparedToday.length > 0 ||
        lockedResult.preparedTomorrow.length > 0 ||
        finalizedOccurrences.length > 0 ||
        expiredEntriesCount > 0;
      if (mutated) {
        for (const listener of this.tickListeners) {
          try {
            listener();
          } catch (error) {
            this.logger.warn(
              'Daily exam tick listener failed: ' + (error instanceof Error ? error.message : 'Unknown error'),
            );
          }
        }
      }

      return { skipped: false as const, eventDate: today, ...summary };
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 500) : 'Unknown scheduler error';
      await this.db.dailyExamSchedulerRun.create({
        data: {
          trigger,
          startedAt: now,
          finishedAt: await this.clock.now(this.db),
          status: 'FAILED',
          eventDate: today,
          summary: {
            preparedToday: lockedResult.preparedToday,
            preparedTomorrow: lockedResult.preparedTomorrow,
            expiredEntriesCount,
            finalizedOccurrences,
          } as Prisma.InputJsonValue,
          error: message,
        },
      });
      throw error;
    }
  }
}
