import { useEffect, useState, type FormEvent } from 'react';
import { api, message, type Subject } from './api';
import { Button } from './components/ui/button';

const path = '/admin/competitions';
const localDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Yangon', year: 'numeric', month: '2-digit', day: '2-digit' });
const dateTime = new Intl.DateTimeFormat('my-MM', { timeZone: 'Asia/Yangon', dateStyle: 'medium', timeStyle: 'short' });
const today = () => localDay.format(new Date());
const labels: Record<string, string> = {
  DRAFT: 'မူကြမ်း', SCHEDULED: 'စတင်ချိန် သတ်မှတ်ပြီး', ACTIVE: 'ဖွင့်ထား', FINALIZING: 'အတည်ပြုဆဲ', FINALIZED: 'ပြီးဆုံး',
  CANCELLED: 'ပယ်ဖျက်ပြီး', IN_PROGRESS: 'ဖြေဆိုဆဲ', VERIFIED: 'အတည်ပြုပြီး', INVALIDATED: 'ရလဒ် ပယ်ဖျက်ပြီး',
};
type Season = { id: string; name: string; startsAt: string; endsAt: string };
type Candidate = { id: string; prompt: string; type: string };
type Scoring = { correct: number; incorrect: number; unanswered: number };
type Draft = {
  seasonId: string; subjectId: string; title: string; day: string; durationMinutes: number; capacity: number;
  minimumCompletedPractice: number; scoring: Scoring;
};
type Event = Omit<Draft, 'day' | 'durationMinutes'> & {
  id: string; status: string; startsAt: string; endsAt: string; durationSeconds: number; checksum: string; pairedAt: string | null;
  questions: { position: number; revision: Candidate }[];
  _count?: { entries: number; questions: number; matches: number };
};
type Entry = {
  id: string; displayName: string; status: string; score: number | null; durationMs: number | null;
  correctCount: number | null; signals: { kind: string; observedAt: string }[];
};
type Log = { id: string; action: string; actorId: string; createdAt: string; data: { reason?: string } };
type Match = { id: string; position: number; playerAId: string; playerBId: string; result: number; processedAt: string | null;
  changes: { userId: string; ratingBefore: number; ratingAfter: number; delta: number; calculationVersion: number }[] };
const empty = (): Draft => ({ seasonId: '', subjectId: '', title: '', day: today(), durationMinutes: 20, capacity: 100,
  minimumCompletedPractice: 0, scoring: { correct: 1, incorrect: 0, unanswered: 0 } });

export function CompetitionDesk({ subjects }: { subjects: Subject[] }) {
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [eventOffset, setEventOffset] = useState(0);
  const [event, setEvent] = useState<Event>();
  const [draft, setDraft] = useState<Draft>(empty);
  const [candidateOffset, setCandidateOffset] = useState(0);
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

  useEffect(() => {
    const request = new AbortController();
    Promise.all([
      api<Season[]>(path + '/seasons', { signal: request.signal }),
      api<Event[]>(path + '?offset=' + eventOffset, { signal: request.signal }),
    ]).then(([nextSeasons, nextEvents]) => {
      if (!request.signal.aborted) { setSeasons(nextSeasons); setEvents(nextEvents); }
    }).catch((failure) => { if (!request.signal.aborted) setError(message(failure)); });
    return () => request.abort();
  }, [eventOffset, revision]);

  useEffect(() => {
    if (!draft.subjectId || (event && event.status !== 'DRAFT')) { setCandidates([]); return; }
    const request = new AbortController();
    setCandidates(undefined);
    api<Candidate[]>(path + '/candidates?' + new URLSearchParams({ subjectId: draft.subjectId, offset: String(candidateOffset) }),
      { signal: request.signal }).then((rows) => {
      if (!request.signal.aborted) setCandidates(rows);
    }).catch((failure) => { if (!request.signal.aborted) setError(message(failure)); });
    return () => request.abort();
  }, [draft.subjectId, candidateOffset, event?.status, revision, event]);

  useEffect(() => {
    setEntries([]); setLogs([]); setMatches([]);
    if (!event) return;
    const request = new AbortController();
    const scope = path + '/' + event.id;
    Promise.all([
      api<Entry[]>(scope + '/entries?offset=' + entryOffset, { signal: request.signal }),
      api<Log[]>(scope + '/audit?offset=' + entryOffset, { signal: request.signal }),
      api<Match[]>(scope + '/matches?offset=' + entryOffset, { signal: request.signal }),
    ]).then(([nextEntries, nextLogs, nextMatches]) => {
      if (!request.signal.aborted) { setEntries(nextEntries); setLogs(nextLogs); setMatches(nextMatches); }
    }).catch((failure) => { if (!request.signal.aborted) setError(message(failure)); });
    return () => request.abort();
  }, [event, entryOffset, revision]);

  function load(details: Event) {
    setEvent(details);
    setDraft({
      seasonId: details.seasonId, subjectId: details.subjectId, title: details.title, day: localDay.format(new Date(details.startsAt)),
      durationMinutes: details.durationSeconds / 60, capacity: details.capacity, minimumCompletedPractice: details.minimumCompletedPractice,
      scoring: details.scoring,
    });
    setSelected(details.questions.map(({ revision }) => revision));
    setReason('');
  }

  async function perform(work: () => Promise<void>, changed = true) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await work();
      if (changed) { setRevision((value) => value + 1); setNotice('သိမ်းဆည်းပြီးပါပြီ။'); }
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  function createSeason(submit: FormEvent<HTMLFormElement>) {
    submit.preventDefault();
    const form = new FormData(submit.currentTarget);
    const values = String(form.get('leagues')).split(',').map((value) => value.trim());
    if (values.length !== 5 || values.some((value) => !/^\d+$/.test(value))) {
      setError('League သတ်မှတ်ချက် ငါးခုကို အနိမ့်မှ အမြင့်သို့ ဖြည့်ပါ။'); return;
    }
    void perform(async () => {
      const season = await api<Season>(path + '/seasons', { method: 'POST', body: {
        name: form.get('name'), startDay: form.get('startDay'), endDayExclusive: form.get('endDay'),
        initialRating: Number(form.get('initialRating')), kFactor: Number(form.get('kFactor')), leagues: values.map(Number),
      } });
      setDraft((current) => ({ ...current, seasonId: season.id }));
    });
  }

  function save(submit: FormEvent) {
    submit.preventDefault();
    void perform(async () => {
      const saved = await api<{ id: string }>(event ? path + '/' + event.id : path, { method: event ? 'PATCH' : 'POST',
        body: { ...draft, revisionIds: selected.map((question) => question.id) } });
      load(await api<Event>(path + '/' + saved.id));
    });
  }

  function action(operation: 'publish' | 'cancel' | 'reconcile') {
    if (!event) return;
    if (operation === 'cancel' && !window.confirm('ပါဝင်သူအားလုံး၏ ရလဒ်ကို ပယ်ဖျက်မည်လား။')) return;
    const scope = path + '/' + event.id;
    void perform(async () => {
      await api(scope + '/' + operation, { method: 'POST', ...(operation === 'cancel' && { body: { reason: reason.trim() } }) });
      load(await api<Event>(scope));
    });
  }

  function invalidate(entry: Entry) {
    if (!window.confirm(entry.displayName + ' ၏ ရလဒ်ကို ပယ်ဖျက်မည်လား။')) return;
    void perform(async () => {
      await api('/admin/competition-entries/' + entry.id + '/invalidate', { method: 'POST', body: { reason: reason.trim() } });
      setReason('');
    });
  }

  function move(index: number, step: number) {
    const next = [...selected];
    const [question] = next.splice(index, 1);
    if (question) next.splice(index + step, 0, question);
    setSelected(next);
  }

  const selectedIds = new Set(selected.map(item => item.id));
  const additions = candidates?.filter(item => !selectedIds.has(item.id)).slice(0, Math.min(20, 50 - selected.length)) ?? [];
  const editable = !event || event.status === 'DRAFT';
  const canVoid = !!event && !event.pairedAt && !['DRAFT', 'FINALIZED', 'CANCELLED'].includes(event.status);
  return <section className="editor stack" aria-labelledby="competition-admin">
    <h2 id="competition-admin">ပြိုင်ပွဲ စီမံခန့်ခွဲမှု</h2>
    {error && <p className="error" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    <details className="inline-box">
      <summary>Elo ရာသီအသစ်</summary>
      <form className="stack" onSubmit={createSeason}>
        <fieldset className="stack" disabled={busy}>
          <label>ရာသီအမည်<input name="name" maxLength={100} required /></label>
          <div className="field-grid">
            <label>စတင်မည့်ရက်<input name="startDay" type="date" required /></label>
            <label>ပြီးဆုံးရက် (ထိုရက် မပါဝင်ပါ)<input name="endDay" type="date" required /></label>
            <label>ကနဦး Elo<input name="initialRating" type="number" min={100} max={3000} defaultValue={1000} required /></label>
            <label>K-factor<input name="kFactor" type="number" min={1} max={64} defaultValue={24} required /></label>
          </div>
          <label>Silver မှ Master အထိ Elo သတ်မှတ်ချက်<input name="leagues" defaultValue="900, 1100, 1300, 1500, 1700" required /></label>
          <Button type="submit">ရာသီ သိမ်းရန်</Button>
        </fieldset>
      </form>
    </details>
    <div className="actions">
      <Button disabled={busy} onClick={() => {
        setEvent(undefined); setDraft(empty()); setSelected([]); setReason(''); setCandidateOffset(0); setEntryOffset(0);
      }}>ပြိုင်ပွဲ မူကြမ်းအသစ်</Button>
      <Button variant="outline" disabled={busy} onClick={() => setRevision((value) => value + 1)}>စာရင်း ပြန်ဖွင့်ရန်</Button>
    </div>
    <ul className="question-list">
      {events.map((row) => <li key={row.id}>
        <button type="button" className="question-row" aria-current={event?.id === row.id ? 'true' : undefined}
          disabled={busy} onClick={() => void perform(async () => {
          load(await api<Event>(path + '/' + row.id)); setEntryOffset(0); setCandidateOffset(0);
        }, false)}><strong>{row.title}</strong>
          <span className="muted">{dateTime.format(new Date(row.startsAt))} · {labels[row.status]} · {row._count?.entries ?? 0} ယောက်</span>
        </button>
      </li>)}
    </ul>
    <Paging offset={eventOffset} size={20} more={events.length === 20} change={setEventOffset} />
    <form className="stack inline-box" onSubmit={save}>
      <h3>{event ? event.title + ' · ' + labels[event.status] : 'ပြိုင်ပွဲ မူကြမ်း'}</h3>
      <fieldset className="stack" disabled={busy || !editable}>
        <div className="field-grid">
          <label>ခေါင်းစဉ်<input value={draft.title} required maxLength={120} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
          <label>မြန်မာရက်စွဲ<input type="date" value={draft.day} required onChange={(e) => setDraft({ ...draft, day: e.target.value })} /></label>
          <label>ရာသီ<select value={draft.seasonId} required onChange={(e) => setDraft({ ...draft, seasonId: e.target.value })}>
            <option value="">ရွေးပါ</option>
            {seasons.map((season) => <option key={season.id} value={season.id}>{season.name}</option>)}
          </select></label>
          <label>ဘာသာရပ်<select value={draft.subjectId} required onChange={(e) => {
            setDraft({ ...draft, subjectId: e.target.value }); setSelected([]); setCandidateOffset(0);
          }}>
            <option value="">ရွေးပါ</option>
            {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select></label>
          <label>အချိန် (မိနစ်)<input type="number" min={1} max={120} required value={draft.durationMinutes}
            onChange={(e) => setDraft({ ...draft, durationMinutes: Number(e.target.value) })} /></label>
          <label>ပါဝင်နိုင်သူ အများဆုံးအရေအတွက်<input type="number" min={2} max={200} required value={draft.capacity}
            onChange={(e) => setDraft({ ...draft, capacity: Number(e.target.value) })} /></label>
          <label>ပြီးထားရမည့် အွန်လိုင်း လေ့ကျင့်မှု အနည်းဆုံးအကြိမ်ရေ<input type="number" min={0} max={100} required value={draft.minimumCompletedPractice}
            onChange={(e) => setDraft({ ...draft, minimumCompletedPractice: Number(e.target.value) })} /></label>
          {(['correct', 'incorrect', 'unanswered'] as const).map((key, index) =>
            <label key={key}>{['အဖြေမှန် အမှတ်', 'အဖြေမှား အမှတ်', 'မဖြေခဲ့သည့် မေးခွန်းအတွက် အမှတ်'][index]}
              <input type="number" min={key === 'correct' ? 1 : -10} max={key === 'correct' ? 10 : 0} required
                value={draft.scoring[key]} onChange={(e) => setDraft({ ...draft, scoring: { ...draft.scoring, [key]: Number(e.target.value) } })} />
            </label>)}
        </div>
        {editable && draft.subjectId && <>
          <h4>အတည်ပြုပြီးသည့် အဆင့်သတ်မှတ်ပြိုင်ပွဲ မေးခွန်းများ</h4>
          {!candidates && !error && <p role="status">ဖွင့်နေသည်…</p>}
          {candidates?.length === 0 && <p>ရွေးနိုင်သော မေးခွန်း မရှိသေးပါ။</p>}
          <div className="actions">
            <Button variant="outline" disabled={!additions.length} onClick={() => setSelected([...selected, ...additions])}>ဤစာမျက်နှာမှ မေးခွန်း {additions.length} ခု ထပ်ရွေးရန်</Button>
            <Button variant="outline" disabled={!selected.length} onClick={() => setSelected([])}>ရွေးထားသည်များ ဖယ်ရန်</Button>
          </div>
          {candidates?.map((candidate) => {
            const checked = selected.some((item) => item.id === candidate.id);
            return <label key={candidate.id} className="check">
              <input type="checkbox" checked={checked} disabled={!checked && selected.length >= 50} onChange={() => setSelected(
                checked ? selected.filter((item) => item.id !== candidate.id) : [...selected, candidate],
              )} /> {candidate.prompt}
            </label>;
          })}
          <Paging offset={candidateOffset} size={50} more={candidates?.length === 50} change={setCandidateOffset} />
        </>}
        {editable && <Button type="submit" disabled={selected.length === 0}>မူကြမ်း သိမ်းရန်</Button>}
      </fieldset>
      <h4>မေးခွန်းအစဉ် အစမ်းကြည့်ရန် · {selected.length} ခု</h4>
      <ol className="answer-preview">
        {selected.map((item, index) => <li key={item.id}>{item.prompt}
          {editable && <div className="actions">
            <Button variant="ghost" disabled={busy || index === 0} onClick={() => move(index, -1)}>အပေါ်သို့ ရွှေ့ရန်</Button>
            <Button variant="ghost" disabled={busy || index === selected.length - 1} onClick={() => move(index, 1)}>အောက်သို့ ရွှေ့ရန်</Button>
          </div>}
        </li>)}
      </ol>
    </form>
    {event && <>
      <div className="actions">
        {event.status === 'DRAFT' && <Button disabled={busy} onClick={() => {
          if (window.confirm('သိမ်းထားသော မူကြမ်းကို ထုတ်ဝေမည်လား။')) action('publish');
        }}>ထုတ်ဝေရန်</Button>}
        {!['DRAFT', 'CANCELLED'].includes(event.status) && <Button variant="outline" disabled={busy} onClick={() => action('reconcile')}>ရလဒ် အတည်ပြုရန်</Button>}
      </div>
      {canVoid && <>
        <label>ရလဒ် သို့မဟုတ် ပြိုင်ပွဲ ပယ်ဖျက်ရသည့် အကြောင်းပြချက်
          <textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </label>
        <Button variant="outline" disabled={busy || !reason.trim()} onClick={() => action('cancel')}>ပြိုင်ပွဲ ပယ်ဖျက်ရန်</Button>
      </>}
      <section className="stack inline-box">
        <h3>ပါဝင်မှုနှင့် စစ်ဆေးရန် အချက်များ</h3>
        {entries.length === 0 && <p>ဤစာမျက်နှာတွင် ပါဝင်သူ မရှိပါ။</p>}
        {entries.map((row) => <div key={row.id}>
          <p>{row.displayName} · {labels[row.status]} · {row.score ?? '—'} မှတ် · မှန် {row.correctCount ?? '—'} · {row.durationMs === null ? '—' : Math.floor(row.durationMs / 1000) + ' စက္ကန့်'}</p>
          {row.signals.map((signal) => <p className="muted" key={signal.kind}>{signal.kind} · {dateTime.format(new Date(signal.observedAt))}</p>)}
          {canVoid && row.status === 'VERIFIED' && <Button variant="ghost" disabled={busy || !reason.trim()} onClick={() => invalidate(row)}>ရလဒ် ပယ်ဖျက်ရန်</Button>}
        </div>)}
        <details className="detail-disclosure">
        <summary>Elo တွက်ချက်မှု</summary>
        {matches.length === 0 && <p>တွဲဖက်ထားသော ပွဲ မရှိပါ။</p>}
        {matches.map((match) => <div key={match.id}>
          <p>#{match.position + 1} · {match.result === 0 ? 'သရေ' : (match.result > 0 ? 'A' : 'B') + ' အနိုင်'} · {match.processedAt ? dateTime.format(new Date(match.processedAt)) : 'စောင့်ဆိုင်းဆဲ'}</p>
          <p className="muted">A {match.playerAId} · B {match.playerBId}</p>
          {match.changes.map((change) => <p className="muted" key={change.userId}>
            {change.userId} · {change.ratingBefore} → {change.ratingAfter} ({change.delta > 0 ? '+' : ''}{change.delta}) · v{change.calculationVersion}
          </p>)}
        </div>)}
        </details>
        <details className="detail-disclosure">
        <summary>စီမံမှု မှတ်တမ်း</summary>
        <p className="muted">Checksum <code>{event.checksum}</code></p>
        {logs.map((log) => <p key={log.id}>{log.action} · {dateTime.format(new Date(log.createdAt))} · {log.actorId}{log.data.reason ? ' · ' + log.data.reason : ''}</p>)}
        </details>
        <Paging offset={entryOffset} size={25} more={[entries, logs, matches].some((rows) => rows.length === 25)} change={setEntryOffset} />
      </section>
    </>}
  </section>;
}

function Paging({ offset, size, more, change }: { offset: number; size: number; more: boolean; change: (offset: number) => void }) {
  if (!offset && !more) return null;
  return <div className="actions">
    <Button variant="outline" disabled={offset === 0} onClick={() => change(Math.max(0, offset - size))}>ယခင်စာမျက်နှာ</Button>
    <Button variant="outline" disabled={!more || offset + size > 5000} onClick={() => change(offset + size)}>နောက်စာမျက်နှာ</Button>
  </div>;
}
