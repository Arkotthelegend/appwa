import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type DailyExamOccurrenceStatus } from '@prisma/client';
import { audit } from './audit';
import { codesFor, requireCode } from './auth';
import { DailyExamService } from './daily-exam';
import { DailyExamGenerator } from './daily-exam-generator';
import {
  effectiveOccurrenceStatus,
  formatMinuteOfDay,
  parseCustomSubjectAllocation,
  parseMinuteOfDay,
  requiredPerCurriculumSubject,
  resolveEffectiveConfigDate,
  resolveSubjectAllocation,
  yangonWindowForDate,
  type DailyExamConfigInput,
  type DailyExamPreviewInput,
} from './daily-exam-rules';
import { DailyExamScheduler } from './daily-exam-scheduler';
import { Database } from './database';
import { LearningClock } from './learning-clock';
import { permissions as p } from './permissions';
import { yangonDay } from './yangon-day';

@Injectable()
export class DailyExamAdmin {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(DailyExamGenerator) private readonly generator: DailyExamGenerator,
    @Inject(DailyExamScheduler) private readonly scheduler: DailyExamScheduler,
    @Inject(DailyExamService) private readonly dailyExam: DailyExamService,
  ) {}

  private buildConfigResponse(
    now: Date,
    config: Awaited<ReturnType<DailyExamScheduler['ensureDefaultConfig']>>,
    todayOccurrences: { schoolGrade: string; status: DailyExamOccurrenceStatus }[],
  ) {
    const todayBlockingStatus =
      todayOccurrences.find((o) => o.status !== 'UNAVAILABLE' && o.status !== 'PREPARING')?.status ?? null;
    const effectiveDate = resolveEffectiveConfigDate(now, todayBlockingStatus, config.startMinuteOfDay);
    const window = yangonWindowForDate(
      effectiveDate,
      config.startMinuteOfDay,
      config.entryWindowSeconds,
      config.durationSeconds,
    );
    const customAllocation = parseCustomSubjectAllocation(config.subjectAllocation, config.questionCount);
    const allocation = resolveSubjectAllocation(config.questionCount, effectiveDate, customAllocation);

    return {
      id: config.id,
      version: config.version,
      enabled: config.enabled,
      timezone: config.timezone,
      startTime: formatMinuteOfDay(config.startMinuteOfDay),
      startMinuteOfDay: config.startMinuteOfDay,
      entryWindowSeconds: config.entryWindowSeconds,
      entryCutoffTime: formatMinuteOfDay(
        Math.floor((config.startMinuteOfDay * 60 + config.entryWindowSeconds) / 60),
      ),
      durationSeconds: config.durationSeconds,
      questionCount: config.questionCount,
      questionType: config.questionType,
      correctPoints: config.correctPoints,
      incorrectPoints: config.incorrectPoints,
      unansweredPoints: config.unansweredPoints,
      maximumAttemptsPerDay: config.maximumAttemptsPerDay,
      updatedAt: config.updatedAt,
      effectiveDate,
      effectiveWindow: window,
      allocationMode: customAllocation ? ('CUSTOM' as const) : ('AUTO' as const),
      customAllocation,
      allocation,
      requiredPerSubject: requiredPerCurriculumSubject(allocation),
      serverNow: now,
    };
  }

  async getOverview(limit = 21) {
    const now = await this.clock.now(this.db);
    const today = yangonDay(now);
    const [configRow, todayOccurrences, occurrenceRows, runs] = await Promise.all([
      this.scheduler.ensureDefaultConfig(this.db),
      this.db.dailyExamOccurrence.findMany({
        where: { eventDate: today },
        select: { schoolGrade: true, status: true },
      }),
      this.db.dailyExamOccurrence.findMany({
        orderBy: [{ eventDate: 'desc' }, { schoolGrade: 'asc' }],
        take: limit + 1,
        include: {
          _count: { select: { entries: true } },
          papers: { select: { id: true, subjectCombination: true, checksum: true, generatedAt: true } },
        },
      }),
      this.listRuns(),
    ]);

    const config = this.buildConfigResponse(now, configRow, todayOccurrences);
    const readiness = await this.generator.checkReadiness(
      this.db,
      configRow.questionCount,
      today,
      configRow.subjectAllocation,
    );
    const occurrences = occurrenceRows.slice(0, limit).map((row) => ({
      ...row,
      effectiveStatus: effectiveOccurrenceStatus(row, now),
      entryCount: row._count.entries,
    }));

    return { config, readiness, occurrences, runs };
  }

  async getConfig() {
    const now = await this.clock.now(this.db);
    const today = yangonDay(now);
    const [config, todayOccurrences] = await Promise.all([
      this.scheduler.ensureDefaultConfig(this.db),
      this.db.dailyExamOccurrence.findMany({
        where: { eventDate: today },
        select: { schoolGrade: true, status: true },
      }),
    ]);
    return this.buildConfigResponse(now, config, todayOccurrences);
  }

  async updateConfig(actorId: string, input: DailyExamConfigInput) {
    const result = await this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actorId), p.competition);
      const current = await this.scheduler.ensureDefaultConfig(tx);
      if (current.version !== input.version) {
        throw new ConflictException({
          code: 'CONFIG_VERSION_CONFLICT',
          message: 'Configuration changed in another session. Refresh and try again.',
        });
      }

      const now = await this.clock.now(tx);
      const today = yangonDay(now);
      const todayOccurrences = await tx.dailyExamOccurrence.findMany({
        where: { eventDate: today },
        select: { schoolGrade: true, status: true },
      });
      const todayBlockingStatus =
        todayOccurrences.find((o) => o.status !== 'UNAVAILABLE' && o.status !== 'PREPARING')?.status ?? null;

      const newStartMinute = parseMinuteOfDay(input.startTime);
      const effectiveDate = resolveEffectiveConfigDate(now, todayBlockingStatus, newStartMinute);

      const updated = await tx.dailyExamConfiguration.updateMany({
        where: { id: 'default', version: input.version },
        data: {
          version: current.version + 1,
          enabled: input.enabled,
          startMinuteOfDay: newStartMinute,
          entryWindowSeconds: input.entryWindowSeconds,
          durationSeconds: input.durationSeconds,
          questionCount: input.questionCount,
          subjectAllocation: input.subjectAllocation
            ? (input.subjectAllocation as Prisma.InputJsonValue)
            : Prisma.DbNull,
          correctPoints: input.correctPoints,
          incorrectPoints: input.incorrectPoints,
          unansweredPoints: input.unansweredPoints,
          updatedById: actorId,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException({
          code: 'CONFIG_VERSION_CONFLICT',
          message: 'Configuration changed in another session. Refresh and try again.',
        });
      }

      await audit(tx, actorId, 'daily_exam.config.update', 'daily_exam_config', 'default', {
        effectiveDate,
        previous: {
          version: current.version,
          enabled: current.enabled,
          startTime: formatMinuteOfDay(current.startMinuteOfDay),
          entryWindowSeconds: current.entryWindowSeconds,
          durationSeconds: current.durationSeconds,
          questionCount: current.questionCount,
          subjectAllocation: current.subjectAllocation ?? null,
        },
        next: {
          version: current.version + 1,
          enabled: input.enabled,
          startTime: input.startTime,
          entryWindowSeconds: input.entryWindowSeconds,
          durationSeconds: input.durationSeconds,
          questionCount: input.questionCount,
          subjectAllocation: input.subjectAllocation ?? null,
        },
      });

      this.dailyExam.clearCaches();
      return this.getConfig();
    });
    this.scheduler.reschedule();
    return result;
  }

  async preview(input: DailyExamPreviewInput) {
    const now = await this.clock.now(this.db);
    const startMinute = parseMinuteOfDay(input.startTime);
    const today = yangonDay(now);
    const todayOcc = await this.db.dailyExamOccurrence.findFirst({
      where: { eventDate: today, status: { notIn: ['UNAVAILABLE', 'PREPARING'] } },
      select: { status: true },
    });
    const effectiveDate = input.eventDate ?? resolveEffectiveConfigDate(now, todayOcc?.status ?? null, startMinute);
    const window = yangonWindowForDate(
      effectiveDate,
      startMinute,
      input.entryWindowSeconds,
      input.durationSeconds,
    );
    const customAllocation = input.subjectAllocation ?? null;
    const allocation = resolveSubjectAllocation(input.questionCount, effectiveDate, customAllocation);
    const readiness = await this.generator.checkReadiness(this.db, input.questionCount, effectiveDate, customAllocation);
    return {
      effectiveDate,
      startsAt: window.startsAt,
      entryClosesAt: window.entryClosesAt,
      endsAt: window.endsAt,
      allocationMode: customAllocation ? ('CUSTOM' as const) : ('AUTO' as const),
      customAllocation,
      allocation,
      requiredPerSubject: requiredPerCurriculumSubject(allocation),
      readiness,
    };
  }

  async readiness(questionCount?: number, day?: string) {
    const now = await this.clock.now(this.db);
    const config = await this.scheduler.ensureDefaultConfig(this.db);
    const targetDay = day ?? yangonDay(now);
    const count = questionCount ?? config.questionCount;
    const customAllocation = count === config.questionCount ? config.subjectAllocation : null;
    return this.generator.checkReadiness(this.db, count, targetDay, customAllocation);
  }

  async listOccurrences(limit = 21, offset = 0) {
    const now = await this.clock.now(this.db);
    const rows = await this.db.dailyExamOccurrence.findMany({
      orderBy: [{ eventDate: 'desc' }, { schoolGrade: 'asc' }],
      skip: offset,
      take: limit + 1,
      include: {
        _count: { select: { entries: true } },
        papers: { select: { id: true, subjectCombination: true, checksum: true, generatedAt: true } },
      },
    });
    const items = rows.slice(0, limit).map((row) => ({
      ...row,
      effectiveStatus: effectiveOccurrenceStatus(row, now),
      entryCount: row._count.entries,
    }));
    return { items, next: rows.length > limit ? offset + limit : null, serverNow: now };
  }

  async occurrenceResults(occurrenceId: string, limit = 50, offset = 0) {
    const occurrence = await this.db.dailyExamOccurrence.findUnique({
      where: { id: occurrenceId },
      include: { papers: { select: { id: true, subjectCombination: true, checksum: true, generatedAt: true } } },
    });
    if (!occurrence) throw new NotFoundException('Daily Exam occurrence not found');
    const [entries, total] = await Promise.all([
      this.db.dailyExamEntry.findMany({
        where: { occurrenceId },
        orderBy: [{ status: 'asc' }, { score: 'desc' }, { correctCount: 'desc' }, { durationMs: 'asc' }, { userId: 'asc' }],
        skip: offset,
        take: limit,
        select: {
          id: true,
          userId: true,
          displayName: true,
          schoolGrade: true,
          subjectCombination: true,
          status: true,
          score: true,
          correctCount: true,
          incorrectCount: true,
          unansweredCount: true,
          answeredCount: true,
          durationMs: true,
          startedAt: true,
          verifiedAt: true,
          invalidatedReason: true,
        },
      }),
      this.db.dailyExamEntry.count({ where: { occurrenceId } }),
    ]);
    return { occurrence, entries, total, next: offset + limit < total ? offset + limit : null };
  }

  async retryOccurrence(actorId: string, occurrenceId: string) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actorId), p.competition);
      const occ = await tx.dailyExamOccurrence.findUnique({ where: { id: occurrenceId } });
      if (!occ) throw new NotFoundException('Daily Exam occurrence not found');
      if (occ.status !== 'UNAVAILABLE' && occ.status !== 'PREPARING') {
        throw new ConflictException('Only unavailable or preparing occurrences can be regenerated');
      }
      const now = await this.clock.now(tx);
      if (now.getTime() >= occ.entryClosesAt.getTime()) {
        throw new ConflictException('Cannot regenerate an occurrence after its entry cutoff has passed');
      }
      const config = await this.scheduler.ensureDefaultConfig(tx);
      const updated = await this.generator.prepareGradeOccurrence(tx, occ.eventDate, occ.schoolGrade, config, now, true);
      await audit(tx, actorId, 'daily_exam.occurrence.retry', 'daily_exam_occurrence', occ.id, {
        eventDate: occ.eventDate,
        schoolGrade: occ.schoolGrade,
        resultingStatus: updated.status,
      });
      this.dailyExam.clearCaches();
      return updated;
    });
  }

  async cancelOccurrence(actorId: string, occurrenceId: string, reason: string) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actorId), p.competition);
      const occ = await tx.dailyExamOccurrence.findUnique({ where: { id: occurrenceId } });
      if (!occ) throw new NotFoundException('Daily Exam occurrence not found');
      if (occ.status === 'COMPLETED' || occ.status === 'CANCELLED') {
        throw new ConflictException('Completed or already cancelled occurrences cannot be cancelled');
      }
      const now = await this.clock.now(tx);
      const openEntries = await tx.dailyExamEntry.findMany({
        where: { occurrenceId: occ.id, status: 'IN_PROGRESS' },
        select: { examSessionId: true },
      });
      if (openEntries.length) {
        await tx.practiceSession.updateMany({
          where: { id: { in: openEntries.map((e) => e.examSessionId) }, completedAt: null },
          data: { completedAt: now, score: 0 },
        });
      }
      await tx.dailyExamEntry.updateMany({
        where: { occurrenceId: occ.id, status: { in: ['IN_PROGRESS', 'VERIFIED'] } },
        data: { status: 'INVALIDATED', invalidatedReason: `Event cancelled: ${reason}` },
      });
      const updated = await tx.dailyExamOccurrence.update({
        where: { id: occ.id },
        data: { status: 'CANCELLED', cancelReason: reason, cancelledAt: now },
      });
      await audit(tx, actorId, 'daily_exam.occurrence.cancel', 'daily_exam_occurrence', occ.id, {
        eventDate: occ.eventDate,
        schoolGrade: occ.schoolGrade,
        reason,
      });
      this.dailyExam.invalidateOccurrenceCache(occ.id);
      return updated;
    });
  }

  async invalidateEntry(actorId: string, entryId: string, reason: string) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actorId), p.competition);
      const entry = await tx.dailyExamEntry.findUnique({ where: { id: entryId } });
      if (!entry) throw new NotFoundException('Daily Exam entry not found');
      if (entry.status !== 'VERIFIED') {
        throw new ConflictException('Only verified entries can be invalidated');
      }
      const updated = await tx.dailyExamEntry.update({
        where: { id: entryId },
        data: { status: 'INVALIDATED', invalidatedReason: reason },
      });
      await audit(tx, actorId, 'daily_exam.entry.invalidate', 'daily_exam_entry', entryId, {
        occurrenceId: entry.occurrenceId,
        userId: entry.userId,
        reason,
      });
      this.dailyExam.invalidateOccurrenceCache(entry.occurrenceId);
      return updated;
    });
  }

  async listRuns(limit = 20) {
    return this.db.dailyExamSchedulerRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
  }

  async runNow(actorId: string) {
    requireCode(await codesFor(this.db, actorId), p.competition);
    const result = await this.scheduler.tick('MANUAL');
    this.dailyExam.clearCaches();
    await this.db.$transaction((tx) =>
      audit(tx, actorId, 'daily_exam.scheduler.run', 'daily_exam_scheduler', 'default', result as unknown as Prisma.InputJsonObject),
    );
    return result;
  }
}
