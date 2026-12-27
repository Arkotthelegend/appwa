import { useI18n } from './i18n';
import { useEffect, useState, type FormEvent } from 'react';
import { AdminDialog, type AdminDialogState } from './AdminDialog';
import { api, message, type Subject } from './api';
import { Button } from './components/ui/button';
import { DailyExamAutomation } from './DailyExamAutomation';

const path = '/admin/competitions';
const localDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Yangon', year: 'numeric', month: '2-digit', day: '2-digit' });
const today = () => localDay.format(new Date());
const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Yangon',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const defaultWindow = { opens: '18:00', closes: '20:00' };
const labels: Record<string, string> = {
  DRAFT: 'မူကြမ်း',
  SCHEDULED: 'စတင်ချိန် သတ်မှတ်ပြီး',
  ACTIVE: 'ဖွင့်ထား',
  FINALIZING: 'အတည်ပြုဆဲ',
  FINALIZED: 'ပြီးဆုံး',
  CANCELLED: 'ပယ်ဖျက်ပြီး',
  IN_PROGRESS: 'ဖြေဆိုဆဲ',
  VERIFIED: 'အတည်ပြုပြီး',
  INVALIDATED: 'ရလဒ် ပယ်ဖျက်ပြီး',
};
type Season = { id: string; name: string; startsAt: string; endsAt: string };
type Candidate = { id: string; prompt: string; type: string; topicId?: string };
type Scoring = { correct: number; incorrect: number; unanswered: number };
type Draft = {
  seasonId: string;
  subjectId: string;
  title: string;
  day: string;
  durationMinutes: number;
  capacity: number;
  minimumCompletedPractice: number;
  scoring: Scoring;
  dailyStart?: string;
  window?: { opens: string; entryCloses?: string; closes: string };
};
type Event = Omit<Draft, 'day' | 'durationMinutes' | 'window'> & {
  id: string;
  status: string;
  startsAt: string;
  endsAt: string;
  entryEndsAt?: string | null;
  durationSeconds: number;
  checksum: string;
  pairedAt: string | null;
  questions: { position: number; revision: Candidate }[];
  format?: 'DAILY' | 'SCHEDULED_WINDOW';
  _count?: { entries: number; questions: number; matches: number };
};
type Entry = {
  id: string;
  displayName: string;
  status: string;
  score: number | null;
  durationMs: number | null;
  correctCount: number | null;
  signals: { kind: string; observedAt: string }[];
};
type Log = { id: string; action: string; actorId: string; createdAt: string; data: { reason?: string } };
type Match = {
  id: string;
  position: number;
  playerAId: string;
  playerBId: string;
  result: number;
  processedAt: string | null;
  changes: { userId: string; ratingBefore: number; ratingAfter: number; delta: number; calculationVersion: number }[];
};
const empty = (): Draft => ({
  seasonId: '',
  subjectId: '',
  title: '',
  day: today(),
  durationMinutes: 20,
  capacity: 100,
  minimumCompletedPractice: 0,
  scoring: { correct: 1, incorrect: 0, unanswered: 0 },
  window: defaultWindow,
});

export function CompetitionDesk({
  subjects,
  view = 'automation',
  onViewChange,
  onDirtyChange,
}: {
  subjects: Subject[];
  view?: 'automation' | 'events';
  onViewChange?: (view: 'automation' | 'events') => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { lang, localize } = useI18n();
  const isEvents = view === 'events';
  const dateTime = new Intl.DateTimeFormat(lang === 'my' ? 'my-MM' : 'en-US', {
    timeZone: 'Asia/Yangon',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [eventOffset, setEventOffset] = useState(0);
  const [event, setEvent] = useState<Event>();
  const [draft, setDraft] = useState<Draft>(() => empty());
  const [savedId, setSavedId] = useState<string>();
  const [candidateOffset, setCandidateOffset] = useState(0);
  const [questionSearch, setQuestionSearch] = useState('');
  const [candidates, setCandidates] = useState<Candidate[]>();
  const [selected, setSelected] = useState<Candidate[]>([]);
  const [entryOffset, setEntryOffset] = useState(0);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);

  const eventsDirty = Boolean(
    isEvents &&
      (!event || event.status === 'DRAFT') &&
      ((!event && (draft.title.trim().length > 0 || selected.length > 0)) ||
        (event &&
          (draft.title !== event.title ||
            selected.length !== event.questions.length ||
            selected.some((item, idx) => item.id !== event.questions[idx]?.revision.id)))),
  );

  useEffect(() => {
    if (!isEvents) return;
    onDirtyChange?.(eventsDirty);
    if (!eventsDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      onDirtyChange?.(false);
    };
  }, [isEvents, eventsDirty, onDirtyChange]);

  useEffect(() => {
    if (!isEvents) return;
    const request = new AbortController();
    Promise.all([
      api<Season[]>(path + '/seasons', { signal: request.signal }),
      api<Event[]>(path + '?offset=' + eventOffset, { signal: request.signal }),
    ])
      .then(([nextSeasons, nextEvents]) => {
        if (!request.signal.aborted) {
          setSeasons(nextSeasons);
          setEvents(nextEvents);
        }
      })
      .catch((failure) => {
        if (!request.signal.aborted) setError(message(failure));
      });
    return () => request.abort();
  }, [isEvents, eventOffset, revision]);

  useEffect(() => {
    if (!isEvents) return;
    if (!draft.subjectId || (event && event.status !== 'DRAFT')) {
      setCandidates([]);
      return;
    }
    const request = new AbortController();
    setCandidates(undefined);
    const query = new URLSearchParams({ subjectId: draft.subjectId, offset: String(candidateOffset) });
    if (questionSearch.trim()) query.set('q', questionSearch.trim());
    api<Candidate[]>(path + '/candidates?' + query, { signal: request.signal })
      .then((rows) => {
        if (!request.signal.aborted) setCandidates(rows);
      })
      .catch((failure) => {
        if (!request.signal.aborted) setError(message(failure));
      });
    return () => request.abort();
  }, [isEvents, draft.subjectId, candidateOffset, questionSearch, revision, event]);

  useEffect(() => {
    setEntries([]);
    setLogs([]);
    setMatches([]);
    if (!isEvents || !event) return;
    const request = new AbortController();
    const scope = path + '/' + event.id;
    Promise.all([
      api<Entry[]>(scope + '/entries?offset=' + entryOffset, { signal: request.signal }),
      api<Log[]>(scope + '/audit?offset=' + entryOffset, { signal: request.signal }),
      api<Match[]>(scope + '/matches?offset=' + entryOffset, { signal: request.signal }),
    ])
      .then(([nextEntries, nextLogs, nextMatches]) => {
        if (!request.signal.aborted) {
          setEntries(nextEntries);
          setLogs(nextLogs);
          setMatches(nextMatches);
        }
      })
      .catch((failure) => {
        if (!request.signal.aborted) setError(message(failure));
      });
    return () => request.abort();
  }, [isEvents, event, entryOffset, revision]);

  function load(details: Event) {
    setEvent(details);
    setDraft({
      seasonId: details.seasonId,
      subjectId: details.subjectId,
      title: details.title,
      day: localDay.format(new Date(details.startsAt)),
      durationMinutes: details.durationSeconds / 60,
      capacity: details.capacity,
      minimumCompletedPractice: details.minimumCompletedPractice,
      scoring: details.scoring,
      dailyStart: details.format !== 'SCHEDULED_WINDOW' ? localTime.format(new Date(details.startsAt)) : undefined,
      window:
        details.format === 'SCHEDULED_WINDOW'
          ? {
              opens: localTime.format(new Date(details.startsAt)),
              entryCloses: details.entryEndsAt ? localTime.format(new Date(details.entryEndsAt)) : undefined,
              closes: localTime.format(new Date(details.endsAt)),
            }
          : undefined,
    });
    setSavedId(details.id);
    setSelected(details.questions.map(({ revision }) => revision));
    setReason('');
  }

  async function perform(work: () => Promise<void>, changed = true) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
      if (changed) {
        setRevision((value) => value + 1);
        setNotice(lang === 'en' ? 'Saved.' : 'သိမ်းဆည်းပြီးပါပြီ။');
      }
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  function createSeason(submit: FormEvent<HTMLFormElement>) {
    submit.preventDefault();
    const form = new FormData(submit.currentTarget);
    const values = String(form.get('leagues')).split(',').map((value) => value.trim());
    if (values.length !== 5 || values.some((value) => !/^\d+$/.test(value))) {
      setError(
        lang === 'en'
          ? 'Enter five Elo league thresholds from lowest to highest.'
          : 'League သတ်မှတ်ချက် ငါးခုကို အနိမ့်မှ အမြင့်သို့ ဖြည့်ပါ။',
      );
      return;
    }
    void perform(async () => {
      const season = await api<Season>(path + '/seasons', {
        method: 'POST',
        body: {
          name: form.get('name'),
          startDay: form.get('startDay'),
          endDayExclusive: form.get('endDay'),
          initialRating: Number(form.get('initialRating')),
          kFactor: Number(form.get('kFactor')),
          leagues: values.map(Number),
        },
      });
      setDraft((current) => ({ ...current, seasonId: season.id }));
    });
  }

  function save(submit: FormEvent) {
    submit.preventDefault();
    void perform(async () => {
      const window = draft.window
        ? {
            opens: draft.window.opens,
            closes: draft.window.closes,
            ...(draft.window.entryCloses ? { entryCloses: draft.window.entryCloses } : {}),
          }
        : undefined;
      const saved = await api<{ id: string }>(savedId ? path + '/' + savedId : path, {
        method: savedId ? 'PATCH' : 'POST',
        body: {
          ...draft,
          seasonId: draft.seasonId,
          window,
          dailyStart: !window && draft.dailyStart !== '00:00' ? draft.dailyStart : undefined,
          revisionIds: selected.map((question) => question.id),
        },
      });
      setSavedId(saved.id);
      load(await api<Event>(path + '/' + saved.id));
    });
  }

  function changeSubject(subjectId: string) {
    setDraft((current) => ({ ...current, subjectId }));
    setSelected([]);
    setCandidateOffset(0);
  }

  function startDraft() {
    setEvent(undefined);
    setSavedId(undefined);
    setDraft(empty());
    setSelected([]);
    setReason('');
    setCandidateOffset(0);
    setEntryOffset(0);
    setQuestionSearch('');
    setError('');
    setNotice('');
  }

  function action(operation: 'publish' | 'cancel' | 'reconcile') {
    if (!event) return;
    const scope = path + '/' + event.id;
    const execute = () => {
      void perform(async () => {
        await api(scope + '/' + operation, { method: 'POST', ...(operation === 'cancel' && { body: { reason: reason.trim() } }) });
        load(await api<Event>(scope));
      });
    };
    if (operation === 'cancel') {
      setDialog({
        title: lang === 'en' ? 'Cancel special event' : 'အထူးပြိုင်ပွဲ ပယ်ဖျက်ရန်',
        description: localize('ပါဝင်သူအားလုံး၏ ရလဒ်ကို ပယ်ဖျက်မည်လား။'),
        summary: event.title,
        confirmLabel: lang === 'en' ? 'Cancel event' : 'ပြိုင်ပွဲ ပယ်ဖျက်မည်',
        tone: 'destructive',
        onConfirm: execute,
      });
      return;
    }
    execute();
  }

  function invalidate(entry: Entry) {
    setDialog({
      title: lang === 'en' ? 'Invalidate participant result' : 'ရလဒ် ပယ်ဖျက်ရန်',
      description: localize('{name} ၏ ရလဒ်ကို ပယ်ဖျက်မည်လား။', { name: entry.displayName }),
      summary: entry.displayName,
      confirmLabel: lang === 'en' ? 'Invalidate result' : 'ရလဒ် ပယ်ဖျက်မည်',
      tone: 'destructive',
      onConfirm: () => {
        void perform(async () => {
          await api('/admin/competition-entries/' + entry.id + '/invalidate', { method: 'POST', body: { reason: reason.trim() } });
          setReason('');
        });
      },
    });
  }

  function move(index: number, step: number) {
    const next = [...selected];
    const [question] = next.splice(index, 1);
    if (question) next.splice(index + step, 0, question);
    setSelected(next);
  }

  const selectedIds = new Set(selected.map((item) => item.id));
  const additions = candidates?.filter((item) => !selectedIds.has(item.id)).slice(0, Math.min(20, 50 - selected.length)) ?? [];
  const editable = !event || event.status === 'DRAFT';
  const canVoid = !!event && !event.pairedAt && !['DRAFT', 'FINALIZED', 'CANCELLED'].includes(event.status);

  return (
    <div className="stack">
      <div className="desk-tabs" role="group" aria-label={localize('ပြိုင်ပွဲ စီမံခန့်ခွဲမှု')}>
        <button
          type="button"
          aria-current={!isEvents ? 'page' : undefined}
          onClick={() => onViewChange?.('automation')}
        >
          {lang === 'en' ? 'Daily Exam Automation' : 'နေ့စဉ် စာမေးပွဲ အလိုအလျောက် စနစ်'}
        </button>
        <button
          type="button"
          aria-current={isEvents ? 'page' : undefined}
          onClick={() => onViewChange?.('events')}
        >
          {lang === 'en' ? 'Special Events (Optional)' : 'အထူးပြိုင်ပွဲများ (ရွေးချယ်နိုင်)'}
        </button>
      </div>

      {!isEvents ? (
        <DailyExamAutomation onDirtyChange={onDirtyChange} />
      ) : (
        <section className="editor stack" aria-labelledby="competition-admin">
          <div className="section-head">
            <h2 id="competition-admin">{lang === 'en' ? 'Special Events & Elo Seasons' : 'အထူးပြိုင်ပွဲနှင့် Elo ရာသီ စီမံခန့်ခွဲမှု'}</h2>
          </div>
          <p className="notice text-sm">
            {lang === 'en'
              ? 'Daily exams run automatically in the Daily Exam Automation tab. Use this section only for optional one-off Elo competitions.'
              : 'နေ့စဉ် စာမေးပွဲများကို «နေ့စဉ် စာမေးပွဲ အလိုအလျောက် စနစ်» တက်ဘ်က အလိုအလျောက် စီမံပေးပါသည်။ ဤအပိုင်းကို ရွေးချယ်နိုင်သော အထူး Elo ပြိုင်ပွဲများအတွက်သာ အသုံးပြုပါ။'}
          </p>
          {error && <p className="error" role="alert">{localize(error)}</p>}
          {notice && <p className="notice" role="status">{localize(notice)}</p>}

          <details className="inline-box">
            <summary>{localize('Elo ရာသီအသစ်')}</summary>
            <form className="stack" onSubmit={createSeason}>
              <fieldset className="stack" disabled={busy}>
                <label>{localize('ရာသီအမည်')}<input name="name" maxLength={100} required /></label>
                <div className="field-grid">
                  <label>{localize('စတင်မည့်ရက်')}<input name="startDay" type="date" required /></label>
                  <label>{localize('ပြီးဆုံးရက် (ထိုရက် မပါဝင်ပါ)')}<input name="endDay" type="date" required /></label>
                  <label>{localize('ကနဦး Elo')}<input name="initialRating" type="number" min={100} max={3000} defaultValue={1000} required /></label>
                  <label>K-factor<input name="kFactor" type="number" min={1} max={64} defaultValue={24} required /></label>
                </div>
                <label>{localize('Silver မှ Master အထိ Elo သတ်မှတ်ချက်')}<input name="leagues" defaultValue="900, 1100, 1300, 1500, 1700" required /></label>
                <Button type="submit">{localize('ရာသီ သိမ်းရန်')}</Button>
              </fieldset>
            </form>
          </details>

          <div className="actions">
            <Button variant="outline" disabled={busy} onClick={startDraft}>{localize('ပြိုင်ပွဲ မူကြမ်းအသစ်')}</Button>
            <Button variant="outline" disabled={busy} onClick={() => setRevision((value) => value + 1)}>{localize('စာရင်း ပြန်ဖွင့်ရန်')}</Button>
          </div>
          <ul className="question-list">
            {events.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="question-row"
                  aria-current={event?.id === row.id ? 'true' : undefined}
                  disabled={busy}
                  onClick={() =>
                    void perform(async () => {
                      load(await api<Event>(path + '/' + row.id));
                      setEntryOffset(0);
                      setCandidateOffset(0);
                    }, false)
                  }
                >
                  <strong>{row.title}</strong>
                  <span className="muted">
                    {dateTime.format(new Date(row.startsAt))} · {localize(labels[row.status] ?? row.status)} ·{' '}
                    {localize('{count} ယောက်', { count: row._count?.entries ?? 0 })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Paging offset={eventOffset} size={20} more={events.length === 20} change={setEventOffset} />

          <form className="stack inline-box" onSubmit={save}>
            <h3>{event ? event.title + ' · ' + localize(labels[event.status] ?? event.status) : localize('ပြိုင်ပွဲ မူကြမ်း')}</h3>
            <fieldset className="stack" disabled={busy || !editable}>
              <div className="field-grid">
                <label>{localize('ခေါင်းစဉ်')}<input value={draft.title} required maxLength={120} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
                <label>{localize('မြန်မာရက်စွဲ')}<input type="date" value={draft.day} required onChange={(e) => setDraft({ ...draft, day: e.target.value })} /></label>
                <label>
                  {localize('ပြိုင်ပွဲ ပုံစံ')}
                  <select
                    value={draft.window ? 'window' : 'daily'}
                    onChange={(e) => setDraft({ ...draft, window: e.target.value === 'window' ? defaultWindow : undefined })}
                  >
                    <option value="daily">{localize('နေ့စဉ် ပြိုင်ပွဲ')}</option>
                    <option value="window">{localize('သတ်မှတ်ချိန် ပြိုင်ပွဲ')}</option>
                  </select>
                </label>
                {!draft.window && (
                  <label>
                    {localize('ဖွင့်ချိန် (မြန်မာစံတော်ချိန်)')}
                    <input type="time" required value={draft.dailyStart ?? '00:00'} onChange={(e) => setDraft({ ...draft, dailyStart: e.target.value })} />
                  </label>
                )}
                {draft.window && (
                  <>
                    <label>
                      {localize('ဖွင့်ချိန် (မြန်မာစံတော်ချိန်)')}
                      <input type="time" required value={draft.window.opens} onChange={(e) => setDraft({ ...draft, window: { ...draft.window!, opens: e.target.value } })} />
                    </label>
                    <label>
                      {localize('ဝင်ရောက်နိုင်သည့် နောက်ဆုံးချိန် (မြန်မာစံတော်ချိန်)')}
                      <input
                        type="time"
                        value={draft.window.entryCloses ?? ''}
                        onChange={(e) => setDraft({ ...draft, window: { ...draft.window!, entryCloses: e.target.value || undefined } })}
                      />
                    </label>
                    <label>
                      {localize('ပိတ်ချိန် (မြန်မာစံတော်ချိန်)')}
                      <input type="time" required value={draft.window.closes} onChange={(e) => setDraft({ ...draft, window: { ...draft.window!, closes: e.target.value } })} />
                    </label>
                    <p>{localize('Free နှင့် Premium နှစ်မျိုးလုံး ပါဝင်နိုင်ပြီး နေ့စဉ်မေးခွန်းခွဲတမ်း မသုံးပါ။')}</p>
                  </>
                )}
                <label>
                  {localize('ရာသီ')}
                  <select value={draft.seasonId} required onChange={(e) => setDraft({ ...draft, seasonId: e.target.value })}>
                    <option value="">{localize('ရွေးပါ')}</option>
                    {seasons.map((season) => (
                      <option key={season.id} value={season.id}>{season.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {localize('ဘာသာရပ်')}
                  <select value={draft.subjectId} required onChange={(e) => changeSubject(e.target.value)}>
                    <option value="">{localize('ရွေးပါ')}</option>
                    {subjects.map((subject) => (
                      <option key={subject.id} value={subject.id}>{subject.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {localize('အချိန် (မိနစ်)')}
                  <input type="number" min={1} max={120} required value={draft.durationMinutes} onChange={(e) => setDraft({ ...draft, durationMinutes: Number(e.target.value) })} />
                </label>
                <label>
                  {localize('ပါဝင်နိုင်သူ အများဆုံးအရေအတွက်')}
                  <input type="number" min={2} max={1000} required value={draft.capacity} onChange={(e) => setDraft({ ...draft, capacity: Number(e.target.value) })} />
                </label>
                <label>
                  {localize('ပြီးထားရမည့် အွန်လိုင်း လေ့ကျင့်မှု အနည်းဆုံးအကြိမ်ရေ')}
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={draft.minimumCompletedPractice}
                    onChange={(e) => setDraft({ ...draft, minimumCompletedPractice: Number(e.target.value) })}
                  />
                </label>
                {(['correct', 'incorrect', 'unanswered'] as const).map((key, index) => (
                  <label key={key}>
                    {[localize('အဖြေမှန် အမှတ်'), localize('အဖြေမှား အမှတ်'), localize('မဖြေခဲ့သည့် မေးခွန်းအတွက် အမှတ်')][index]}
                    <input
                      type="number"
                      min={key === 'correct' ? 1 : -10}
                      max={key === 'correct' ? 10 : 0}
                      required
                      value={draft.scoring[key]}
                      onChange={(e) => setDraft({ ...draft, scoring: { ...draft.scoring, [key]: Number(e.target.value) } })}
                    />
                  </label>
                ))}
              </div>

              {editable && draft.subjectId && (
                <>
                  <div className="actions">
                    <a href="?desk=questions&record=new&ranked=true" target="_blank" rel="noopener">
                      {localize('ပြိုင်ပွဲ မေးခွန်းအသစ် ရေးရန်')}
                    </a>
                    <a href="?desk=questions&import=github&ranked=true" target="_blank" rel="noopener">
                      {localize('GitHub repository မှ အစုလိုက် တင်သွင်းရန်')}
                    </a>
                  </div>
                  <h4>{localize('အတည်ပြုပြီးသည့် အဆင့်သတ်မှတ်ပြိုင်ပွဲ မေးခွန်းများ')}</h4>
                  <label>
                    {localize('ပြိုင်ပွဲ မေးခွန်းများ ရှာရန်')}
                    <input
                      type="search"
                      maxLength={120}
                      value={questionSearch}
                      onChange={(e) => {
                        setCandidateOffset(0);
                        setQuestionSearch(e.target.value);
                      }}
                    />
                  </label>
                  {!candidates && !error && <p role="status">{localize('ဖွင့်နေသည်…')}</p>}
                  {candidates?.length === 0 && <p>{localize('ရွေးနိုင်သော မေးခွန်း မရှိသေးပါ။')}</p>}
                  <div className="actions">
                    <Button variant="outline" disabled={!additions.length} onClick={() => setSelected([...selected, ...additions])}>
                      {localize('ဤစာမျက်နှာမှ မေးခွန်း {count} ခု ထပ်ရွေးရန်', { count: additions.length })}
                    </Button>
                    <Button variant="outline" disabled={!selected.length} onClick={() => setSelected([])}>
                      {localize('ရွေးထားသည်များ ဖယ်ရန်')}
                    </Button>
                  </div>
                  {candidates?.map((candidate) => {
                    const checked = selected.some((item) => item.id === candidate.id);
                    return (
                      <label key={candidate.id} className="check">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!checked && selected.length >= 50}
                          onChange={() =>
                            setSelected(checked ? selected.filter((item) => item.id !== candidate.id) : [...selected, candidate])
                          }
                        />{' '}
                        {candidate.prompt}
                      </label>
                    );
                  })}
                  <Paging offset={candidateOffset} size={50} more={candidates?.length === 50} change={setCandidateOffset} />
                </>
              )}
              {editable && <Button type="submit" disabled={!selected.length}>{localize('မူကြမ်း သိမ်းရန်')}</Button>}
            </fieldset>

            <h4>{localize('မေးခွန်းအစဉ် အစမ်းကြည့်ရန် · {count} ခု', { count: selected.length })}</h4>
            <ol className="answer-preview">
              {selected.map((item, index) => (
                <li key={item.id}>
                  {item.prompt}
                  {editable && (
                    <div className="actions">
                      <Button variant="ghost" disabled={busy || index === 0} onClick={() => move(index, -1)}>
                        {localize('အပေါ်သို့ ရွှေ့ရန်')}
                      </Button>
                      <Button variant="ghost" disabled={busy || index === selected.length - 1} onClick={() => move(index, 1)}>
                        {localize('အောက်သို့ ရွှေ့ရန်')}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </form>

          {event && (
            <>
              <div className="actions">
                {event.status === 'DRAFT' && (
                  <Button
                    disabled={busy}
                    onClick={() => {
                      setDialog({
                        title: lang === 'en' ? 'Publish special event' : 'အထူးပြိုင်ပွဲ ထုတ်ဝေရန်',
                        description: localize('သိမ်းထားသော မူကြမ်းကို ထုတ်ဝေမည်လား။'),
                        summary: event.title,
                        confirmLabel: localize('ထုတ်ဝေရန်'),
                        onConfirm: () => action('publish'),
                      });
                    }}
                  >
                    {localize('ထုတ်ဝေရန်')}
                  </Button>
                )}
                {!['DRAFT', 'CANCELLED'].includes(event.status) && (
                  <Button variant="outline" disabled={busy} onClick={() => action('reconcile')}>
                    {localize('ရလဒ် အတည်ပြုရန်')}
                  </Button>
                )}
              </div>
              {canVoid && (
                <>
                  <label>
                    {localize('ရလဒ် သို့မဟုတ် ပြိုင်ပွဲ ပယ်ဖျက်ရသည့် အကြောင်းပြချက်')}{' '}
                    <textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
                  </label>
                  <Button variant="outline" disabled={busy || !reason.trim()} onClick={() => action('cancel')}>
                    {localize('ပြိုင်ပွဲ ပယ်ဖျက်ရန်')}
                  </Button>
                </>
              )}
              <section className="stack inline-box">
                <h3>{localize('ပါဝင်မှုနှင့် စစ်ဆေးရန် အချက်များ')}</h3>
                {entries.length === 0 && <p>{localize('ဤစာမျက်နှာတွင် ပါဝင်သူ မရှိပါ။')}</p>}
                {entries.map((row) => (
                  <div key={row.id}>
                    <p>
                      {row.displayName} · {localize(labels[row.status] ?? row.status)} ·{' '}
                      {localize('{score} မှတ် · မှန် {correct}', {
                        score: row.score ?? '—',
                        correct: row.correctCount ?? '—',
                      })}{' '}
                      · {row.durationMs === null ? '—' : localize('{count} စက္ကန့်', { count: Math.floor(row.durationMs / 1000) })}
                    </p>
                    {row.signals.map((signal) => (
                      <p className="muted" key={signal.kind}>
                        {signal.kind} · {dateTime.format(new Date(signal.observedAt))}
                      </p>
                    ))}
                    {canVoid && row.status === 'VERIFIED' && (
                      <Button variant="ghost" disabled={busy || !reason.trim()} onClick={() => invalidate(row)}>
                        {localize('ရလဒ် ပယ်ဖျက်ရန်')}
                      </Button>
                    )}
                  </div>
                ))}
                <details className="detail-disclosure">
                  <summary>{localize('Elo တွက်ချက်မှု')}</summary>
                  {matches.length === 0 && <p>{localize('တွဲဖက်ထားသော ပွဲ မရှိပါ။')}</p>}
                  {matches.map((match) => (
                    <div key={match.id}>
                      <p>
                        #{match.position + 1} · {match.result === 0 ? localize('သရေ') : localize('{side} အနိုင်', { side: match.result > 0 ? 'A' : 'B' })} ·{' '}
                        {match.processedAt ? dateTime.format(new Date(match.processedAt)) : localize('စောင့်ဆိုင်းဆဲ')}
                      </p>
                      <p className="muted">
                        A {match.playerAId} · B {match.playerBId}
                      </p>
                      {match.changes.map((change) => (
                        <p className="muted" key={change.userId}>
                          {change.userId} · {change.ratingBefore} → {change.ratingAfter} ({change.delta > 0 ? '+' : ''}
                          {change.delta}) · v{change.calculationVersion}
                        </p>
                      ))}
                    </div>
                  ))}
                </details>
                <details className="detail-disclosure">
                  <summary>{localize('စီမံမှု မှတ်တမ်း')}</summary>
                  <p className="muted">
                    {localize('စစ်ဆေးကုဒ်')} <code>{event.checksum}</code>
                  </p>
                  {logs.map((log) => (
                    <p key={log.id}>
                      {log.action} · {dateTime.format(new Date(log.createdAt))} · {log.actorId}
                      {log.data.reason ? ' · ' + log.data.reason : ''}
                    </p>
                  ))}
                </details>
                <Paging offset={entryOffset} size={25} more={[entries, logs, matches].some((rows) => rows.length === 25)} change={setEntryOffset} />
              </section>
            </>
          )}
        </section>
      )}
      <AdminDialog state={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}

function Paging({ offset, size, more, change }: { offset: number; size: number; more: boolean; change: (offset: number) => void }) {
  const { localize } = useI18n();
  if (!offset && !more) return null;
  return (
    <div className="actions">
      <Button variant="outline" disabled={offset === 0} onClick={() => change(Math.max(0, offset - size))}>
        {localize('ယခင်စာမျက်နှာ')}
      </Button>
      <Button variant="outline" disabled={!more || offset + size > 5000} onClick={() => change(offset + size)}>
        {localize('နောက်စာမျက်နှာ')}
      </Button>
    </div>
  );
}
