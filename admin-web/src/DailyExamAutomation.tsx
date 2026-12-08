import { useEffect, useState, type FormEvent } from 'react';
import {
  api,
  message,
  type DailyExamConfig,
  type DailyExamEntry,
  type DailyExamOccurrence,
  type DailyExamPreview,
  type DailyExamReadiness,
  type DailyExamRun,
} from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

const base = '/admin/daily-exam';

function addSecondsToTime(hhmm: string, seconds: number): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const totalSec = h * 3600 + m * 60 + seconds;
  const clamped = Math.min(86399, Math.max(0, totalSec));
  const oh = Math.floor(clamped / 3600).toString().padStart(2, '0');
  const om = Math.floor((clamped % 3600) / 60).toString().padStart(2, '0');
  const os = (clamped % 60).toString().padStart(2, '0');
  return os === '00' ? `${oh}:${om}` : `${oh}:${om}:${os}`;
}

export function DailyExamAutomation({ onBack }: { onBack?: () => void }) {
  const { lang, localize } = useI18n();
  const dateTime = new Intl.DateTimeFormat(lang === 'my' ? 'my-MM' : 'en-US', {
    timeZone: 'Asia/Yangon',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const [config, setConfig] = useState<DailyExamConfig>();
  const [enabled, setEnabled] = useState(true);
  const [startTime, setStartTime] = useState('18:00');
  const [entryWindowMinutes, setEntryWindowMinutes] = useState(5);
  const [durationSeconds, setDurationSeconds] = useState(60);
  const [questionCount, setQuestionCount] = useState(18);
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

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api<DailyExamConfig>(`${base}/config`, { signal: controller.signal }),
      api<DailyExamReadiness>(`${base}/readiness`, { signal: controller.signal }),
      api<{ items: DailyExamOccurrence[] }>(`${base}/occurrences?limit=21`, { signal: controller.signal }),
      api<DailyExamRun[]>(`${base}/runs`, { signal: controller.signal }),
    ])
      .then(([cfg, ready, occs, runList]) => {
        if (controller.signal.aborted) return;
        setConfig(cfg);
        setEnabled(cfg.enabled);
        setStartTime(cfg.startTime);
        setEntryWindowMinutes(Math.max(1, Math.round(cfg.entryWindowSeconds / 60)));
        setDurationSeconds(cfg.durationSeconds);
        setQuestionCount(cfg.questionCount);
        setCorrectPoints(cfg.correctPoints);
        setIncorrectPoints(cfg.incorrectPoints);
        setUnansweredPoints(cfg.unansweredPoints);
        setReadiness(ready);
        setOccurrences(occs.items);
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
    void runAction(async () => {
      const next = await api<DailyExamPreview>(`${base}/preview`, {
        method: 'POST',
        body: {
          startTime,
          entryWindowSeconds: entryWindowMinutes * 60,
          durationSeconds,
          questionCount,
        },
      });
      setPreview(next);
      setReadiness(next.readiness);
    });
  }

  function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!config) return;
    void runAction(async () => {
      const updated = await api<DailyExamConfig>(`${base}/config`, {
        method: 'PUT',
        body: {
          version: config.version,
          enabled,
          startTime,
          entryWindowSeconds: entryWindowMinutes * 60,
          durationSeconds,
          questionCount,
          correctPoints,
          incorrectPoints,
          unansweredPoints,
        },
      });
      setConfig(updated);
      setPreview(undefined);
    }, localize('နေ့စဉ် စာမေးပွဲ ပြင်ဆင်ချက်များကို သိမ်းဆည်းပြီးပါပြီ။'));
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
    }, localize('စာမေးပွဲ မေးခွန်းအစုကို ပြန်လည်ဖန်တီးပြီးပါပြီ။'));
  }

  function cancelOccurrence(occ: DailyExamOccurrence) {
    const reason = window.prompt(localize('ပယ်ဖျက်ရသည့် အကြောင်းပြချက်ကို ရေးပါ'));
    if (!reason?.trim()) return;
    void runAction(async () => {
      await api(`${base}/occurrences/${occ.id}/cancel`, {
        method: 'POST',
        body: { reason: reason.trim() },
      });
    }, localize('စာမေးပွဲကို ပယ်ဖျက်ပြီးပါပြီ။'));
  }

  function invalidateEntry(entry: DailyExamEntry) {
    const reason = window.prompt(localize('{name} ၏ ရလဒ်ကို ပယ်ဖျက်ရသည့် အကြောင်းပြချက်', { name: entry.displayName }));
    if (!reason?.trim()) return;
    void runAction(async () => {
      await api(`${base}/entries/${entry.id}/invalidate`, {
        method: 'POST',
        body: { reason: reason.trim() },
      });
      if (selectedOccurrence) await inspectResults(selectedOccurrence);
    }, localize('ရလဒ်ကို ပယ်ဖျက်ပြီးပါပြီ။'));
  }

  function runSchedulerNow() {
    void runAction(async () => {
      await api(`${base}/run-now`, { method: 'POST' });
    }, localize('အလိုအလျောက် စနစ်ကို လုပ်ဆောင်ပြီးပါပြီ။'));
  }

  const entryCutoffPreview = addSecondsToTime(startTime, entryWindowMinutes * 60);
  const latestCompletionPreview = addSecondsToTime(startTime, entryWindowMinutes * 60 + durationSeconds);
  const shownAllocation = preview?.allocation ?? config?.allocation;
  const shownEffectiveDate = preview?.effectiveDate ?? config?.effectiveDate;

  return (
    <section className="editor stack" aria-labelledby="daily-exam-automation-title">
      <div className="section-head">
        <h2 id="daily-exam-automation-title">{localize('နေ့စဉ် စာမေးပွဲ အလိုအလျောက် စနစ်')}</h2>
        <div className="actions">
          {onBack && (
            <Button variant="outline" disabled={busy} onClick={onBack}>
              {localize('ပြိုင်ပွဲစာရင်းသို့')}
            </Button>
          )}
          <Button variant="outline" disabled={busy} onClick={runSchedulerNow}>
            {localize('ယခု ချက်ချင်း စစ်ဆေးလုပ်ဆောင်ရန်')}
          </Button>
        </div>
      </div>

      {error && <p className="error" role="alert">{localize(error)}</p>}
      {notice && <p className="notice" role="status">{localize(notice)}</p>}

      <form className="stack" onSubmit={handleSave}>
        <fieldset className="stack" disabled={busy || !config}>
          <div className="inline-box stack">
            <h3>{localize('အလိုအလျောက် စနစ် အခြေအနေ')}</h3>
            <label className="github-import-check">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              <span>{enabled ? localize('ဖွင့်ထားသည် (Enabled)') : localize('ပိတ်ထားသည် (Disabled)')}</span>
            </label>
            {shownEffectiveDate && (
              <p className="text-xs muted">
                {localize('သက်ရောက်မည့်ရက်')}: <strong>{shownEffectiveDate}</strong> · Timezone: Asia/Yangon
              </p>
            )}
          </div>

          <div className="field-grid">
            <label>
              <span>{localize('စတင်ဖွင့်ချိန် (Asia/Yangon)')}</span>
              <input type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </label>
            <label>
              <span>{localize('ဝင်ခွင့်ကာလ (မိနစ်)')}</span>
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
              <span>{localize('မေးခွန်း အရေအတွက် (6–50)')}</span>
              <input
                type="number"
                min={6}
                max={50}
                required
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
              />
            </label>
            <label>
              <span>{localize('ဖြေဆိုချိန် (စက္ကန့်)')}</span>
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
              <span>{localize('အဖြေမှန် အမှတ်')}</span>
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
              <span>{localize('အဖြေမှား အမှတ်')}</span>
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
              <span>{localize('မဖြေခဲ့သည့် မေးခွန်းအတွက် အမှတ်')}</span>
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

          <div className="inline-box text-xs space-y-1">
            <p>
              <strong>{localize('ဝင်ခွင့်ပိတ်ချိန်')}:</strong> {entryCutoffPreview} ·{' '}
              <strong>{localize('နောက်ဆုံး ပြီးဆုံးချိန်')}:</strong> {latestCompletionPreview}
            </p>
            <p className="muted">
              {localize('မေးခွန်းအမျိုးအစား')}: SINGLE_CHOICE · {localize('Free နှင့် Premium နှစ်မျိုးလုံး ပါဝင်နိုင်သည် · တစ်ရက် ၁ ကြိမ်')}
            </p>
          </div>

          <div className="actions">
            <Button type="button" variant="outline" onClick={handlePreview}>
              {localize('ကြိုတင်စစ်ဆေးရန်')}
            </Button>
            <Button type="submit">
              {localize('ပြင်ဆင်ချက်များ သိမ်းဆည်းရန်')}
            </Button>
          </div>
        </fieldset>
      </form>

      {shownAllocation && (
        <div className="inline-box stack">
          <h3>{localize('ဘာသာရပ်အလိုက် မေးခွန်းခွဲဝေမှု')} ({shownEffectiveDate})</h3>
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
          <h3>{localize('အတန်းအလိုက် မေးခွန်းဘဏ် အသင့်ဖြစ်မှု')} ({readiness.eventDate})</h3>
          <div className="grid gap-3">
            {readiness.grades.map((grade) => (
              <div key={grade.schoolGrade} className="p-3 rounded-lg border border-slate-200 bg-card space-y-2">
                <div className="flex items-center justify-between">
                  <strong>{grade.schoolGrade.replace('G', 'Grade ')}</strong>
                  <span className={grade.ready ? 'text-emerald-700 text-xs font-semibold' : 'text-rose-700 text-xs font-semibold'}>
                    {grade.ready ? localize('အသင့်ဖြစ်ပြီ') : localize('မေးခွန်း မပြည့်စုံသေးပါ')}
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

      <div className="inline-box stack">
        <h3>{localize('နေ့စဉ် စာမေးပွဲ မှတ်တမ်းများ')}</h3>
        {occurrences.length === 0 ? (
          <p className="muted text-xs">{localize('နေ့စဉ် စာမေးပွဲ မှတ်တမ်း မရှိသေးပါ။')}</p>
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
                      {localize('ပြန်လည်ဖန်တီးရန်')}
                    </Button>
                  )}
                  {!['COMPLETED', 'CANCELLED'].includes(occ.status) && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => cancelOccurrence(occ)}>
                      {localize('ပယ်ဖျက်ရန်')}
                    </Button>
                  )}
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void inspectResults(occ)}>
                    {localize('ရလဒ်များ ကြည့်ရန်')}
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
            {localize('ပါဝင်သူ ရလဒ်များ')} — {selectedOccurrence.eventDate} ({selectedOccurrence.schoolGrade.replace('G', 'Grade ')})
          </h3>
          {entries.length === 0 ? (
            <p className="muted text-xs">{localize('ရလဒ် မရှိသေးပါ။')}</p>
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
                      {localize('ရလဒ် ပယ်ဖျက်ရန်')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="inline-box stack">
        <h3>{localize('အလိုအလျောက် စနစ် လုပ်ဆောင်မှု မှတ်တမ်း')}</h3>
        {runs.length === 0 ? (
          <p className="muted text-xs">{localize('မှတ်တမ်း မရှိသေးပါ။')}</p>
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
    </section>
  );
}
