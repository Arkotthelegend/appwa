import { useEffect, useState, type FormEvent } from 'react';
import { AdminDialog, type AdminDialogState } from './AdminDialog';
import {
  api,
  message,
  type DailyExamConfig,
  type DailyExamEntry,
  type DailyExamOccurrence,
  type DailyExamPreview,
  type DailyExamReadiness,
  type DailyExamRun,
  type DailyExamSlot,
} from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

const base = '/admin/daily-exam';

type DailyExamTab = 'schedule' | 'results' | 'logs';
const slotMeta: { key: DailyExamSlot; en: string; my: string }[] = [
  { key: 'MYANMAR', en: 'Myanmar', my: 'မြန်မာစာ' },
  { key: 'ENGLISH', en: 'English', my: 'အင်္ဂလိပ်စာ' },
  { key: 'MATHEMATICS', en: 'Mathematics', my: 'သင်္ချာ' },
  { key: 'PHYSICS', en: 'Physics', my: 'ရူပဗေဒ' },
  { key: 'CHEMISTRY', en: 'Chemistry', my: 'ဓာတုဗေဒ' },
  { key: 'ELECTIVE', en: 'Biology / Economics (Elective)', my: 'ဇီဝဗေဒ / ဘောဂဗေဒ (ရွေးချယ်)' },
];
const defaultCustomAllocation: Record<DailyExamSlot, number> = {
  MYANMAR: 3,
  ENGLISH: 3,
  MATHEMATICS: 3,
  PHYSICS: 3,
  CHEMISTRY: 3,
  ELECTIVE: 3,
};
const sumAllocation = (alloc: Record<DailyExamSlot, number>) =>
  slotMeta.reduce((sum, { key }) => sum + (Number.isFinite(alloc[key]) ? alloc[key] : 0), 0);
const splitEvenly = (total: number): Record<DailyExamSlot, number> => {
  const clamped = Math.max(6, Math.min(50, Math.round(total)));
  const baseCount = Math.floor(clamped / 6);
  const rem = clamped % 6;
  const next = { ...defaultCustomAllocation };
  slotMeta.forEach(({ key }, idx) => {
    next[key] = baseCount + (idx < rem ? 1 : 0);
  });
  return next;
};

function addSecondsToTime(hhmm: string, seconds: number): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const totalSec = h * 3600 + m * 60 + seconds;
  const clamped = Math.min(86399, Math.max(0, totalSec));
  const oh = Math.floor(clamped / 3600).toString().padStart(2, '0');
  const om = Math.floor((clamped % 3600) / 60).toString().padStart(2, '0');
  const os = (clamped % 60).toString().padStart(2, '0');
  return os === '00' ? `${oh}:${om}` : `${oh}:${om}:${os}`;
}

export function DailyExamAutomation({
  onBack,
  onDirtyChange,
}: {
  onBack?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { lang } = useI18n();
  const tr = (en: string, my: string) => (lang === 'en' ? en : my);
  const dateTime = new Intl.DateTimeFormat(lang === 'my' ? 'my-MM' : 'en-US', {
    timeZone: 'Asia/Yangon',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const [tab, setTab] = useState<DailyExamTab>('schedule');
  const [config, setConfig] = useState<DailyExamConfig>();
  const [enabled, setEnabled] = useState(true);
  const [startTime, setStartTime] = useState('18:00');
  const [entryWindowMinutes, setEntryWindowMinutes] = useState(5);
  const [durationSeconds, setDurationSeconds] = useState(60);
  const [questionCount, setQuestionCount] = useState(18);
  const [allocationMode, setAllocationMode] = useState<'AUTO' | 'CUSTOM'>('AUTO');
  const [customAllocation, setCustomAllocation] = useState<Record<DailyExamSlot, number>>(defaultCustomAllocation);
  const [correctPoints, setCorrectPoints] = useState(1);
  const [incorrectPoints, setIncorrectPoints] = useState(0);
  const [unansweredPoints, setUnansweredPoints] = useState(0);

  const [preview, setPreview] = useState<DailyExamPreview>();
  const [readiness, setReadiness] = useState<DailyExamReadiness>();
  const [occurrences, setOccurrences] = useState<DailyExamOccurrence[]>([]);
  const [runs, setRuns] = useState<DailyExamRun[]>([]);
  const [selectedOccurrence, setSelectedOccurrence] = useState<DailyExamOccurrence>();
  const [entries, setEntries] = useState<DailyExamEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);

  const effectiveQuestionCount = allocationMode === 'CUSTOM' ? sumAllocation(customAllocation) : questionCount;
  const allocationChanged = Boolean(
    config &&
      (allocationMode !== (config.allocationMode ?? 'AUTO') ||
        (allocationMode === 'CUSTOM' &&
          JSON.stringify(customAllocation) !== JSON.stringify(config.customAllocation ?? config.allocation))),
  );

  const dirty = Boolean(
    config &&
      (enabled !== config.enabled ||
        startTime !== config.startTime ||
        entryWindowMinutes !== Math.max(1, Math.round(config.entryWindowSeconds / 60)) ||
        durationSeconds !== config.durationSeconds ||
        effectiveQuestionCount !== config.questionCount ||
        allocationChanged ||
        correctPoints !== config.correctPoints ||
        incorrectPoints !== config.incorrectPoints ||
        unansweredPoints !== config.unansweredPoints),
  );

  useEffect(() => {
    onDirtyChange?.(dirty);
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      onDirtyChange?.(false);
    };
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    const controller = new AbortController();
    api<{
      config: DailyExamConfig;
      readiness: DailyExamReadiness;
      occurrences: DailyExamOccurrence[];
      runs: DailyExamRun[];
    }>(`${base}/overview?limit=21`, { signal: controller.signal })
      .then(({ config: cfg, readiness: ready, occurrences: occs, runs: runList }) => {
        if (controller.signal.aborted) return;
        setConfig(cfg);
        setEnabled(cfg.enabled);
        setStartTime(cfg.startTime);
        setEntryWindowMinutes(Math.max(1, Math.round(cfg.entryWindowSeconds / 60)));
        setDurationSeconds(cfg.durationSeconds);
        setQuestionCount(cfg.questionCount);
        setAllocationMode(cfg.allocationMode ?? (cfg.customAllocation ? 'CUSTOM' : 'AUTO'));
        setCustomAllocation(cfg.customAllocation ?? cfg.allocation ?? defaultCustomAllocation);
        setCorrectPoints(cfg.correctPoints);
        setIncorrectPoints(cfg.incorrectPoints);
        setUnansweredPoints(cfg.unansweredPoints);
        setReadiness(ready);
        setOccurrences(occs);
        setRuns(runList);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(message(failure));
      });
    return () => controller.abort();
  }, [revision]);

  async function runAction(work: () => Promise<void>, successMessage?: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
      setRevision((v) => v + 1);
      if (successMessage) setNotice(successMessage);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  function handlePreview() {
    if (allocationMode === 'CUSTOM' && (effectiveQuestionCount < 6 || effectiveQuestionCount > 50)) {
      setError(
        tr(
          'Total custom questions across subjects must be between 6 and 50.',
          'ဘာသာရပ်အလိုက် စုစုပေါင်း မေးခွန်းအရေအတွက်သည် ၆ မှ ၅၀ ကြား ဖြစ်ရပါမည်။',
        ),
      );
      return;
    }
    void runAction(async () => {
      const next = await api<DailyExamPreview>(`${base}/preview`, {
        method: 'POST',
        body: {
          startTime,
          entryWindowSeconds: entryWindowMinutes * 60,
          durationSeconds,
          questionCount: effectiveQuestionCount,
          subjectAllocation: allocationMode === 'CUSTOM' ? customAllocation : null,
        },
      });
      setPreview(next);
      setReadiness(next.readiness);
    });
  }

  function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!config) return;
    if (allocationMode === 'CUSTOM' && (effectiveQuestionCount < 6 || effectiveQuestionCount > 50)) {
      setError(
        tr(
          'Total custom questions across subjects must be between 6 and 50.',
          'ဘာသာရပ်အလိုက် စုစုပေါင်း မေးခွန်းအရေအတွက်သည် ၆ မှ ၅၀ ကြား ဖြစ်ရပါမည်။',
        ),
      );
      return;
    }
    void runAction(async () => {
      const updated = await api<DailyExamConfig>(`${base}/config`, {
        method: 'PUT',
        body: {
          version: config.version,
          enabled,
          startTime,
          entryWindowSeconds: entryWindowMinutes * 60,
          durationSeconds,
          questionCount: effectiveQuestionCount,
          subjectAllocation: allocationMode === 'CUSTOM' ? customAllocation : null,
          correctPoints,
          incorrectPoints,
          unansweredPoints,
        },
      });
      setConfig(updated);
      setQuestionCount(updated.questionCount);
      setAllocationMode(updated.allocationMode ?? 'AUTO');
      setCustomAllocation(updated.customAllocation ?? updated.allocation);
      setPreview(undefined);
    }, tr('Daily exam settings saved.', 'နေ့စဉ် စာမေးပွဲ ပြင်ဆင်ချက်များကို သိမ်းဆည်းပြီးပါပြီ။'));
  }

  async function inspectResults(occ: DailyExamOccurrence) {
    setSelectedOccurrence(occ);
    setEntries([]);
    try {
      const data = await api<{ entries: DailyExamEntry[] }>(`${base}/occurrences/${occ.id}/results`);
      setEntries(data.entries);
    } catch (failure) {
      setError(message(failure));
    }
  }

  function retryOccurrence(occ: DailyExamOccurrence) {
    void runAction(async () => {
      await api(`${base}/occurrences/${occ.id}/retry`, { method: 'POST' });
    }, tr('Rebuilt exam question set.', 'စာမေးပွဲ မေးခွန်းအစုကို ပြန်လည်ဖန်တီးပြီးပါပြီ။'));
  }

  function cancelOccurrence(occ: DailyExamOccurrence) {
    setDialog({
      title: tr('Cancel daily exam occurrence', 'နေ့စဉ် စာမေးပွဲ ပယ်ဖျက်ရန်'),
      description: tr(
        'Provide a reason for cancelling this scheduled exam.',
        'ပယ်ဖျက်ရသည့် အကြောင်းပြချက်ကို ရေးပါ။',
      ),
      summary: `${occ.eventDate} · ${occ.schoolGrade.replace('G', 'Grade ')}`,
      confirmLabel: tr('Cancel exam', 'ပယ်ဖျက်မည်'),
      tone: 'destructive',
      input: {
        label: tr('Reason', 'အကြောင်းပြချက်'),
        placeholder: tr('Enter reason…', 'အကြောင်းပြချက် ရေးပါ…'),
        required: true,
        maxLength: 500,
      },
      onConfirm: (reason) => {
        void runAction(async () => {
          await api(`${base}/occurrences/${occ.id}/cancel`, {
            method: 'POST',
            body: { reason },
          });
        }, tr('Exam occurrence cancelled.', 'စာမေးပွဲကို ပယ်ဖျက်ပြီးပါပြီ။'));
      },
    });
  }

  function invalidateEntry(entry: DailyExamEntry) {
    setDialog({
      title: tr('Invalidate exam result', 'စာမေးပွဲ ရလဒ် ပယ်ဖျက်ရန်'),
      description: tr(
        'Provide a reason for invalidating this learner result.',
        'ရလဒ် ပယ်ဖျက်ရသည့် အကြောင်းပြချက်ကို ရေးပါ။',
      ),
      summary: `${entry.displayName} · ${entry.subjectCombination}`,
      confirmLabel: tr('Invalidate result', 'ရလဒ် ပယ်ဖျက်မည်'),
      tone: 'destructive',
      input: {
        label: tr('Reason', 'အကြောင်းပြချက်'),
        placeholder: tr('Enter reason…', 'အကြောင်းပြချက် ရေးပါ…'),
        required: true,
        maxLength: 500,
      },
      onConfirm: (reason) => {
        void runAction(async () => {
          await api(`${base}/entries/${entry.id}/invalidate`, {
            method: 'POST',
            body: { reason },
          });
          if (selectedOccurrence) await inspectResults(selectedOccurrence);
        }, tr('Result invalidated.', 'ရလဒ်ကို ပယ်ဖျက်ပြီးပါပြီ။'));
      },
    });
  }

  function runSchedulerNow() {
    void runAction(async () => {
      await api(`${base}/run-now`, { method: 'POST' });
    }, tr('Automation check completed.', 'အလိုအလျောက် စနစ်ကို လုပ်ဆောင်ပြီးပါပြီ။'));
  }

  const entryCutoffPreview = addSecondsToTime(startTime, entryWindowMinutes * 60);
  const latestCompletionPreview = addSecondsToTime(startTime, entryWindowMinutes * 60 + durationSeconds);
  const shownAllocation = preview?.allocation ?? config?.allocation;
  const shownEffectiveDate = preview?.effectiveDate ?? config?.effectiveDate;

  return (
    <section className="editor stack" aria-labelledby="daily-exam-automation-title">
      <div className="section-head">
        <h2 id="daily-exam-automation-title">{tr('Daily Exam Automation', 'နေ့စဉ် စာမေးပွဲ အလိုအလျောက် စနစ်')}</h2>
        <div className="actions">
          {onBack && (
            <Button variant="outline" disabled={busy} onClick={onBack}>
              {tr('Back to competitions', 'ပြိုင်ပွဲစာရင်းသို့')}
            </Button>
          )}
          <Button variant="outline" disabled={busy} onClick={runSchedulerNow}>
            {tr('Run check now', 'ယခု ချက်ချင်း စစ်ဆေးလုပ်ဆောင်ရန်')}
          </Button>
        </div>
      </div>

      <div className="desk-tabs" role="group" aria-label={tr('Daily exam sections', 'နေ့စဉ် စာမေးပွဲ ကဏ္ဍများ')}>
        <button type="button" aria-current={tab === 'schedule' ? 'page' : undefined} onClick={() => setTab('schedule')}>
          {tr('Schedule & Readiness', 'အချိန်ဇယားနှင့် အသင့်ဖြစ်မှု')}
        </button>
        <button type="button" aria-current={tab === 'results' ? 'page' : undefined} onClick={() => setTab('results')}>
          {tr('Occurrences & Results', 'စာမေးပွဲမှတ်တမ်းနှင့် ရလဒ်များ')}
          {occurrences.length > 0 && <span className="desk-tab-badge">{occurrences.length}</span>}
        </button>
        <button type="button" aria-current={tab === 'logs' ? 'page' : undefined} onClick={() => setTab('logs')}>
          {tr('Automation Logs', 'စနစ် လုပ်ဆောင်မှုမှတ်တမ်း')}
        </button>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}

      {tab === 'schedule' && (
        <>
          <form className="stack" onSubmit={handleSave}>
            <fieldset className="stack" disabled={busy || !config}>
              <div className="inline-box stack">
                <h3>{tr('Automation status', 'အလိုအလျောက် စနစ် အခြေအနေ')}</h3>
                <label className="github-import-check">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                  />
                  <span>{enabled ? tr('Enabled', 'ဖွင့်ထားသည်') : tr('Disabled', 'ပိတ်ထားသည်')}</span>
                </label>
                {shownEffectiveDate && (
                  <p className="text-xs muted">
                    {tr('Effective date', 'သက်ရောက်မည့်ရက်')}: <strong>{shownEffectiveDate}</strong> · Asia/Yangon
                  </p>
                )}
              </div>

              <div className="field-grid">
                <label>
                  <span>{tr('Start time (Asia/Yangon)', 'စတင်ဖွင့်ချိန် (Asia/Yangon)')}</span>
                  <input type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                </label>
                <label>
                  <span>{tr('Entry window (minutes)', 'ဝင်ခွင့်ကာလ (မိနစ်)')}</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    required
                    value={entryWindowMinutes}
                    onChange={(e) => setEntryWindowMinutes(Number(e.target.value))}
                  />
                </label>
                <label>
                  <span>
                    {allocationMode === 'CUSTOM'
                      ? tr('Question count (auto-summed)', 'စုစုပေါင်း မေးခွန်း (အလိုအလျောက်ပေါင်း)')
                      : tr('Question count (6–50)', 'မေးခွန်း အရေအတွက် (၆–၅၀)')}
                  </span>
                  <input
                    type="number"
                    min={6}
                    max={50}
                    required
                    disabled={allocationMode === 'CUSTOM'}
                    value={effectiveQuestionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                  />
                </label>
                <label>
                  <span>{tr('Duration (seconds)', 'ဖြေဆိုချိန် (စက္ကန့်)')}</span>
                  <input
                    type="number"
                    min={60}
                    max={3600}
                    required
                    value={durationSeconds}
                    onChange={(e) => setDurationSeconds(Number(e.target.value))}
                  />
                </label>
              </div>

              <div className="field-grid">
                <label>
                  <span>{tr('Correct points', 'အဖြေမှန် အမှတ်')}</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    required
                    value={correctPoints}
                    onChange={(e) => setCorrectPoints(Number(e.target.value))}
                  />
                </label>
                <label>
                  <span>{tr('Incorrect points', 'အဖြေမှား အမှတ်')}</span>
                  <input
                    type="number"
                    min={-10}
                    max={0}
                    required
                    value={incorrectPoints}
                    onChange={(e) => setIncorrectPoints(Number(e.target.value))}
                  />
                </label>
                <label>
                  <span>{tr('Unanswered points', 'မဖြေခဲ့သည့် မေးခွန်းအတွက် အမှတ်')}</span>
                  <input
                    type="number"
                    min={-10}
                    max={0}
                    required
                    value={unansweredPoints}
                    onChange={(e) => setUnansweredPoints(Number(e.target.value))}
                  />
                </label>
              </div>

              <div className="inline-box stack">
                <div className="section-head">
                  <h3>{tr('Allocation by subject', 'ဘာသာရပ်အလိုက် မေးခွန်းခွဲဝေမှု သတ်မှတ်ရန်')}</h3>
                  <div className="actions">
                    <Button
                      type="button"
                      size="sm"
                      variant={allocationMode === 'AUTO' ? 'default' : 'outline'}
                      onClick={() => {
                        setQuestionCount(effectiveQuestionCount >= 6 && effectiveQuestionCount <= 50 ? effectiveQuestionCount : 18);
                        setAllocationMode('AUTO');
                      }}
                    >
                      {tr('Auto (even split)', 'အလိုအလျောက်')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={allocationMode === 'CUSTOM' ? 'default' : 'outline'}
                      onClick={() => {
                        if (allocationMode !== 'CUSTOM') {
                          setCustomAllocation(splitEvenly(questionCount));
                          setAllocationMode('CUSTOM');
                        }
                      }}
                    >
                      {tr('Custom per subject', 'စိတ်ကြိုက် သတ်မှတ်')}
                    </Button>
                  </div>
                </div>

                {allocationMode === 'AUTO' ? (
                  <p className="muted text-xs">
                    {tr(
                      'Splits the total question count evenly across all 6 slots (Myanmar, English, Mathematics, Physics, Chemistry, Biology/Economics), rotating any remainder by day.',
                      'မေးခွန်းစုစုပေါင်းကို ဘာသာရပ် ၆ ခုလုံးသို့ အလိုအလျောက် ညီတူခွဲဝေပေးပါမည်။',
                    )}
                  </p>
                ) : (
                  <div className="stack">
                    <div className="field-grid">
                      {slotMeta.map(({ key, en, my }) => (
                        <label key={key}>
                          <span>{tr(en, my)}</span>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            required
                            value={customAllocation[key]}
                            onChange={(e) => {
                              const parsed = Math.max(0, Math.min(50, Math.floor(Number(e.target.value) || 0)));
                              setCustomAllocation((prev) => ({ ...prev, [key]: parsed }));
                            }}
                          />
                        </label>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className={effectiveQuestionCount < 6 || effectiveQuestionCount > 50 ? 'error' : 'muted'}>
                        {tr('Total questions', 'စုစုပေါင်း မေးခွန်း')}: <strong>{effectiveQuestionCount}</strong> / 50 ({tr('min 6, set 0 to skip a subject', 'အနည်းဆုံး ၆၊ မထည့်လိုသော ဘာသာကို 0 ထားနိုင်')})
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setCustomAllocation(splitEvenly(effectiveQuestionCount))}
                      >
                        {tr('Split evenly', 'ညီတူပြန်ခွဲရန်')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="inline-box text-xs space-y-1">
                <p>
                  <strong>{tr('Entry closes', 'ဝင်ခွင့်ပိတ်ချိန်')}:</strong> {entryCutoffPreview} ·{' '}
                  <strong>{tr('Latest finish', 'နောက်ဆုံး ပြီးဆုံးချိန်')}:</strong> {latestCompletionPreview} ·{' '}
                  <strong>{tr('Leaderboard release', 'အဆင့်ဇယား ထုတ်ပြန်ချိန်')}:</strong>{' '}
                  {tr('21:00 (9:00 PM)', '21:00 (ည ၉:၀၀ နာရီ)')}
                </p>
                <p className="muted">
                  {tr(
                    'Question type: SINGLE_CHOICE · Open to Free and Premium learners · Once per day',
                    'မေးခွန်းအမျိုးအစား: SINGLE_CHOICE · Free နှင့် Premium နှစ်မျိုးလုံး ပါဝင်နိုင်သည် · တစ်ရက် ၁ ကြိမ်',
                  )}
                </p>
              </div>

              <div className="actions">
                <Button type="button" variant="outline" onClick={handlePreview}>
                  {tr('Preview allocation', 'ကြိုတင်စစ်ဆေးရန်')}
                </Button>
                <Button type="submit">
                  {tr('Save settings', 'ပြင်ဆင်ချက်များ သိမ်းဆည်းရန်')}
                </Button>
              </div>
            </fieldset>
          </form>

          {shownAllocation && (
            <div className="inline-box stack">
              <h3>
                {tr('Question allocation by subject', 'ဘာသာရပ်အလိုက် မေးခွန်းခွဲဝေမှု')} ({shownEffectiveDate}) ·{' '}
                {(preview?.allocationMode ?? config?.allocationMode ?? 'AUTO') === 'CUSTOM'
                  ? tr('Custom', 'စိတ်ကြိုက်')
                  : tr('Auto', 'အလိုအလျောက်')}
              </h3>
              <div className="flex flex-wrap gap-2 text-xs">
                {Object.entries(shownAllocation).map(([slot, count]) => (
                  <span key={slot} className="px-2.5 py-1 rounded bg-slate-100 text-slate-800 font-medium">
                    {slot === 'ELECTIVE' ? 'BIOLOGY / ECONOMICS' : slot}: {count}
                  </span>
                ))}
              </div>
            </div>
          )}

          {readiness && (
            <div className="inline-box stack">
              <h3>{tr('Question bank readiness by grade', 'အတန်းအလိုက် မေးခွန်းဘဏ် အသင့်ဖြစ်မှု')} ({readiness.eventDate})</h3>
              <div className="grid gap-3">
                {readiness.grades.map((grade) => (
                  <div key={grade.schoolGrade} className="p-3 rounded-lg border border-slate-200 bg-card space-y-2">
                    <div className="flex items-center justify-between">
                      <strong>{grade.schoolGrade.replace('G', 'Grade ')}</strong>
                      <span className={grade.ready ? 'text-emerald-700 text-xs font-semibold' : 'text-rose-700 text-xs font-semibold'}>
                        {grade.ready ? tr('Ready', 'အသင့်ဖြစ်ပြီ') : tr('Missing questions', 'မေးခွန်း မပြည့်စုံသေးပါ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      {grade.subjects.map((sub) => (
                        <span
                          key={sub.curriculumSubject}
                          className={`px-2 py-1 rounded ${sub.missing > 0 ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700'}`}
                        >
                          {sub.curriculumSubject}: {sub.available} / {sub.required}
                        </span>
                      ))}
                    </div>
                    {grade.warnings.length > 0 && (
                      <p className="text-xs text-rose-600">{grade.warnings.join(' ')}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'results' && (
        <>
          <div className="inline-box stack">
            <h3>{tr('Daily exam occurrences', 'နေ့စဉ် စာမေးပွဲ မှတ်တမ်းများ')}</h3>
            {occurrences.length === 0 ? (
              <p className="muted text-xs">{tr('No daily exam records yet.', 'နေ့စဉ် စာမေးပွဲ မှတ်တမ်း မရှိသေးပါ။')}</p>
            ) : (
              <div className="space-y-2">
                {occurrences.map((occ) => (
                  <div key={occ.id} className="p-3 rounded-lg border border-slate-200 bg-card flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <strong>{occ.eventDate} · {occ.schoolGrade.replace('G', 'Grade ')}</strong>
                      <span className="ml-2 px-2 py-0.5 rounded bg-slate-100">{occ.effectiveStatus}</span>
                      <span className="ml-2 muted">{occ.questionCount} Q · {occ.durationSeconds}s · {occ.entryCount} entries</span>
                      {occ.unavailableReason && <p className="text-rose-600 mt-1">{occ.unavailableReason}</p>}
                      {occ.cancelReason && <p className="text-rose-600 mt-1">{occ.cancelReason}</p>}
                    </div>
                    <div className="actions">
                      {(occ.status === 'UNAVAILABLE' || occ.status === 'PREPARING') && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => retryOccurrence(occ)}>
                          {tr('Rebuild', 'ပြန်လည်ဖန်တီးရန်')}
                        </Button>
                      )}
                      {!['COMPLETED', 'CANCELLED'].includes(occ.status) && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => cancelOccurrence(occ)}>
                          {tr('Cancel', 'ပယ်ဖျက်ရန်')}
                        </Button>
                      )}
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void inspectResults(occ)}>
                        {tr('View results', 'ရလဒ်များ ကြည့်ရန်')}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedOccurrence && (
            <div className="inline-box stack">
              <h3>
                {tr('Learner results', 'ပါဝင်သူ ရလဒ်များ')} — {selectedOccurrence.eventDate} ({selectedOccurrence.schoolGrade.replace('G', 'Grade ')})
              </h3>
              {entries.length === 0 ? (
                <p className="muted text-xs">{tr('No results yet.', 'ရလဒ် မရှိသေးပါ။')}</p>
              ) : (
                <ul className="queue">
                  {entries.map((entry) => (
                    <li key={entry.id}>
                      <div>
                        <strong>{entry.displayName}</strong> · {entry.subjectCombination} · {entry.status} ·{' '}
                        {entry.score !== null ? `${entry.score}/${selectedOccurrence.questionCount}` : '—'}
                        {entry.durationMs !== null ? ` · ${(entry.durationMs / 1000).toFixed(1)}s` : ''}
                        {entry.invalidatedReason && <span className="text-rose-600 ml-2">({entry.invalidatedReason})</span>}
                      </div>
                      {entry.status === 'VERIFIED' && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => invalidateEntry(entry)}>
                          {tr('Invalidate', 'ရလဒ် ပယ်ဖျက်ရန်')}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      {tab === 'logs' && (
        <div className="inline-box stack">
          <h3>{tr('Automation run logs', 'အလိုအလျောက် စနစ် လုပ်ဆောင်မှု မှတ်တမ်း')}</h3>
          {runs.length === 0 ? (
            <p className="muted text-xs">{tr('No automation logs yet.', 'မှတ်တမ်း မရှိသေးပါ။')}</p>
          ) : (
            <ul className="queue">
              {runs.slice(0, 10).map((run) => (
                <li key={run.id}>
                  <div>
                    <strong>{run.trigger}</strong> · {run.status} · {run.eventDate} · {dateTime.format(new Date(run.startedAt))}
                    {run.error && <p className="text-rose-600 text-xs">{run.error}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <AdminDialog state={dialog} onClose={() => setDialog(null)} />
    </section>
  );
}
