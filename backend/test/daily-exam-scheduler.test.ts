import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Environment } from '../src/config';
import { DEFAULT_DAILY_EXAM_CONFIG } from '../src/daily-exam-rules';
import {
  DailyExamScheduler,
  MAX_TIMER_DELAY_MS,
  RETRY_ON_ERROR_DELAY_MS,
  STARTUP_TICK_DELAY_MS,
} from '../src/daily-exam-scheduler';
import type { Database } from '../src/database';
import type { DailyExamGenerator } from '../src/daily-exam-generator';
import type { LearningClock } from '../src/learning-clock';
import type { LearningSessions } from '../src/learning-sessions';

function createSchedulerHarness(options: {
  enabled: boolean;
  initialNow: Date;
  configOverride?: Partial<typeof DEFAULT_DAILY_EXAM_CONFIG>;
  onTickResult?: (trigger: string) => {
    skipped: false;
    eventDate: string;
    configEnabled: boolean;
    preparedToday: string[];
    preparedTomorrow: string[];
    expiredEntriesCount: number;
    finalizedOccurrences: string[];
  };
}) {
  let config = { ...DEFAULT_DAILY_EXAM_CONFIG, ...options.configOverride };
  const clockNow = vi.fn(async () => new Date(Date.now()));
  const ensureConfig = vi.fn(async () => config);
  const runs: Array<{ trigger: string; status: string }> = [];

  const tx = {
    $queryRaw: vi.fn(async () => [{ locked: true }]),
    dailyExamConfiguration: {
      findUnique: ensureConfig,
      create: vi.fn(async () => config),
    },
    dailyExamOccurrence: {
      findUnique: vi.fn(async () => ({ status: 'SCHEDULED', startsAt: new Date(Date.now() + 60_000) })),
      findMany: vi.fn(async () => []),
      update: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
  };

  const db = {
    dailyExamConfiguration: {
      findUnique: ensureConfig,
      create: vi.fn(async () => config),
    },
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
    dailyExamEntry: {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
    },
    dailyExamOccurrence: {
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    dailyExamSchedulerRun: {
      create: vi.fn(async ({ data }: { data: { trigger: string; status: string } }) => {
        runs.push({ trigger: data.trigger, status: data.status });
        return data;
      }),
    },
  };

  const clock = { now: clockNow };
  const generator = {
    prepareGradeOccurrence: vi.fn(async () => ({ status: 'SCHEDULED' })),
  };
  const sessions = { state: vi.fn(async () => ({})) };
  const env = { DAILY_EXAM_IN_PROCESS_SCHEDULER: options.enabled } as Environment;

  vi.setSystemTime(options.initialNow);

  const scheduler = new DailyExamScheduler(
    db as unknown as Database,
    clock as unknown as LearningClock,
    generator as unknown as DailyExamGenerator,
    sessions as unknown as LearningSessions,
    env,
  );

  if (options.onTickResult) {
    vi.spyOn(scheduler, 'tick').mockImplementation(async (trigger = 'SCHEDULER') => options.onTickResult!(trigger));
  }

  return {
    scheduler,
    db,
    tx,
    clockNow,
    ensureConfig,
    runs,
    setConfig: (next: Partial<typeof DEFAULT_DAILY_EXAM_CONFIG>) => {
      config = { ...config, ...next };
    },
  };
}

describe('DailyExamScheduler in-process lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('does not arm timers when DAILY_EXAM_IN_PROCESS_SCHEDULER is false', async () => {
    const h = createSchedulerHarness({
      enabled: false,
      initialNow: new Date('2027-01-02T17:30:00+06:30'),
    });
    const tickSpy = vi.spyOn(h.scheduler, 'tick');

    h.scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(MAX_TIMER_DELAY_MS * 2);

    expect(tickSpy).not.toHaveBeenCalled();
    expect(h.clockNow).not.toHaveBeenCalled();
    h.scheduler.onModuleDestroy();
  });

  it('runs a startup tick after 5s, fires the next checkpoint once, and notifies listeners only on mutations', async () => {
    const listener = vi.fn();
    let tickCount = 0;

    const h = createSchedulerHarness({
      enabled: true,
      initialNow: new Date('2027-01-02T17:35:00+06:30'),
    });

    const origTick = h.scheduler.tick.bind(h.scheduler);
    const tickSpy = vi.spyOn(h.scheduler, 'tick').mockImplementation(async (trigger = 'SCHEDULER') => {
      tickCount += 1;
      if (tickCount === 2) {
        // Simulate a mutating tick at PREWARM (17:40)
        h.tx.dailyExamOccurrence.findUnique.mockResolvedValueOnce({
          status: 'PREPARING',
          startsAt: new Date('2027-01-02T18:00:00+06:30'),
        });
      }
      return origTick(trigger);
    });

    const unsubscribe = h.scheduler.registerOnTick(listener);
    h.scheduler.onApplicationBootstrap();

    // Before 5s startup delay, no tick has run
    await vi.advanceTimersByTimeAsync(STARTUP_TICK_DELAY_MS - 1);
    expect(tickSpy).not.toHaveBeenCalled();

    // At 5s, startup tick runs (no mutations -> listener not called)
    await vi.advanceTimersByTimeAsync(1);
    expect(tickSpy).toHaveBeenCalledTimes(1);
    expect(tickSpy).toHaveBeenLastCalledWith('SCHEDULER');
    expect(listener).not.toHaveBeenCalled();

    // Advance to 17:40:00 +06:30 (PREWARM checkpoint: 4m 55s remaining)
    const toPrewarm = Date.parse('2027-01-02T17:40:00+06:30') - Date.now();
    await vi.advanceTimersByTimeAsync(toPrewarm);
    expect(tickSpy).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenCalledTimes(1);

    // Waiting a minute past PREWARM must not double-fire
    await vi.advanceTimersByTimeAsync(60_000);
    expect(tickSpy).toHaveBeenCalledTimes(2);

    // Advance to 17:55:00 +06:30 (RETRY_BEFORE_OPEN)
    const toRetry = Date.parse('2027-01-02T17:55:00+06:30') - Date.now();
    await vi.advanceTimersByTimeAsync(toRetry);
    expect(tickSpy).toHaveBeenCalledTimes(3);
    expect(listener).toHaveBeenCalledTimes(1); // no-op tick does not fire listener

    unsubscribe();
    h.scheduler.onModuleDestroy();
  });

  it('reschedules cleanly when config changes and stops on destroy', async () => {
    const h = createSchedulerHarness({
      enabled: true,
      initialNow: new Date('2027-01-02T17:30:00+06:30'),
      onTickResult: () => ({
        skipped: false,
        eventDate: '2027-01-02',
        configEnabled: true,
        preparedToday: [],
        preparedTomorrow: [],
        expiredEntriesCount: 0,
        finalizedOccurrences: [],
      }),
    });
    const tickSpy = vi.spyOn(h.scheduler, 'tick');

    h.scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(STARTUP_TICK_DELAY_MS);
    expect(tickSpy).toHaveBeenCalledTimes(1);

    // Change start time to 18:10 -> next checkpoint moves from 17:40 to 17:50
    h.setConfig({ startMinuteOfDay: 18 * 60 + 10 });
    h.scheduler.reschedule();
    await vi.advanceTimersByTimeAsync(0);

    // Reaching the old 17:40 checkpoint must NOT fire a tick
    const toOldPrewarm = Date.parse('2027-01-02T17:40:00+06:30') - Date.now();
    await vi.advanceTimersByTimeAsync(toOldPrewarm);
    expect(tickSpy).toHaveBeenCalledTimes(1);

    // Reaching the new 17:50 checkpoint MUST fire
    const toNewPrewarm = Date.parse('2027-01-02T17:50:00+06:30') - Date.now();
    await vi.advanceTimersByTimeAsync(toNewPrewarm);
    expect(tickSpy).toHaveBeenCalledTimes(2);

    // Destroy stops subsequent checkpoints (18:05 RETRY_BEFORE_OPEN)
    h.scheduler.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(tickSpy).toHaveBeenCalledTimes(2);
  });

  it('retries planning after 60s following a transient DB error', async () => {
    const h = createSchedulerHarness({
      enabled: true,
      initialNow: new Date('2027-01-02T17:38:00+06:30'),
      onTickResult: () => ({
        skipped: false,
        eventDate: '2027-01-02',
        configEnabled: true,
        preparedToday: [],
        preparedTomorrow: [],
        expiredEntriesCount: 0,
        finalizedOccurrences: [],
      }),
    });
    const tickSpy = vi.spyOn(h.scheduler, 'tick');

    // First config read (during planNextTick after startup tick) fails transiently
    h.ensureConfig.mockRejectedValueOnce(new Error('Connection reset'));

    h.scheduler.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(STARTUP_TICK_DELAY_MS);
    expect(tickSpy).toHaveBeenCalledTimes(1);

    // Before 60s retry delay, planning has not recovered yet
    await vi.advanceTimersByTimeAsync(RETRY_ON_ERROR_DELAY_MS - 1);
    expect(h.ensureConfig).toHaveBeenCalledTimes(1);

    // At 60s, planNextTick retries and schedules 17:40 PREWARM
    await vi.advanceTimersByTimeAsync(1);
    expect(h.ensureConfig).toHaveBeenCalledTimes(2);

    const toPrewarm = Date.parse('2027-01-02T17:40:00+06:30') - Date.now();
    await vi.advanceTimersByTimeAsync(toPrewarm);
    expect(tickSpy).toHaveBeenCalledTimes(2);

    h.scheduler.onModuleDestroy();
  });
});
