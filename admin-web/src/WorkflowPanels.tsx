import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Copy, RefreshCw, Search, X } from 'lucide-react';
import { api, message, personLabel, query, type ExplanationTask, type ImageAsset,
  type Page, type ReportRow, type Revision, type Subject, type UserRow } from './api';
import { AssetPreview, RichText, UploadField } from './ContentPreview';
import { RevisionSnapshot } from './RevisionHistory';
import { Button } from './components/ui/button';
import { pickSearch, type QueueLocation } from './adminLocation';
import { useI18n } from './i18n';
import { useSupportLabels } from './SupportKnowledgeDesk';

type Can = (permission: string) => boolean;

function usePage<T>(path: string, keepPrevious = false) {
  const [data, setData] = useState<Page<T>>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [key, setKey] = useState(0);
  const currentRequest = useRef<AbortController | null>(null);
  const lastPath = useRef(path);
  useEffect(() => {
    const abort = new AbortController();
    currentRequest.current = abort;
    setBusy(true);
    if (!keepPrevious || lastPath.current !== path) setData(undefined);
    lastPath.current = path;
    setError('');
    api<Page<T>>(path, { signal: abort.signal }).then(result => {
      if (!abort.signal.aborted) setData(result);
    }).catch((failure) => {
      if (!abort.signal.aborted) setError(message(failure));
    }).finally(() => { if (!abort.signal.aborted) setBusy(false); });
    return () => abort.abort();
  }, [path, key, keepPrevious]);

  async function more() {
    const signal = currentRequest.current?.signal;
    if (!data?.next || busy || !signal || signal.aborted) return;
    setError('');
    setBusy(true);
    try {
      const result = await api<Page<T>>(path + (path.includes('?') ? '&' : '?') + 'after=' + encodeURIComponent(data.next), { signal });
      if (signal.aborted) return;
      setData((previous) => ({ items: [...(previous?.items ?? []), ...result.items], next: result.next }));
    } catch (failure) { if (!signal.aborted) setError(message(failure)); }
    finally { if (!signal.aborted) setBusy(false); }
  }
  return { data, busy, error, more, refresh: () => setKey((value) => value + 1) };
}

function PageControls({ page, emptyText }: { page: ReturnType<typeof usePage>; emptyText?: string }) {
  const { t, localize } = useI18n();
  return <div className="actions">
    {page.busy && <span role="status">{t('loading')}</span>}
    {page.error && <><p role="alert" className="error">{localize(page.error)}</p><Button variant="outline" onClick={page.refresh}>{t('retry')}</Button></>}
    {page.data?.next && <Button variant="outline" disabled={page.busy} onClick={() => void page.more()}>{t('loadMoreBtn')}</Button>}
    {!page.busy && page.data?.items.length === 0 && <p className="muted">{emptyText ?? t('noRecords')}</p>}
  </div>;
}

function Filter({ label, options, value, onChange }: {
  label: string; options: Record<string, string>; value?: string; onChange: (value: string) => void;
}) {
  const { localize } = useI18n();
  return <label>{label}<select value={value ?? ''} onChange={(event) => onChange(event.target.value)}>
    <option value="">{localize("အားလုံး")}</option>
    {Object.entries(options).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
  </select></label>;
}

const reportResolutionTemplates = {
  en: [
    { status: 'RESOLVED', note: 'Thank you for reporting this. We updated the correct answer key.' },
    { status: 'RESOLVED', note: 'Thank you for catching this. We fixed the wording and typo.' },
    { status: 'REJECTED', note: 'We reviewed this question and confirmed the current answer and explanation are accurate.' },
    { status: 'DUPLICATE', note: 'This issue was already reported and is being tracked under the primary report.' },
  ],
  my: [
    { status: 'RESOLVED', note: 'အကြောင်းကြားပေးတဲ့အတွက် ကျေးဇူးတင်ပါတယ်။ အဖြေမှန်ကို ပြင်ဆင်ပြီးပါပြီ။' },
    { status: 'RESOLVED', note: 'စာလုံးပေါင်းနှင့် စာသားအမှားကို ပြင်ဆင်ပြီးပါပြီ။ ကျေးဇူးတင်ပါတယ်။' },
    { status: 'REJECTED', note: 'မေးခွန်းနှင့် အဖြေမှန်ကို ပြန်လည်စစ်ဆေးပြီး လက်ရှိအဖြေသည် မှန်ကန်ကြောင်း အတည်ပြုပါသည်။' },
    { status: 'DUPLICATE', note: 'ဤအမှားကို အခြားတိုင်ကြားချက်တွင် မှတ်တမ်းတင်ပြီးဖြစ်ပါသည်။' },
  ],
} as const;

export function ReportInbox({ can, catalog, search, updateSearch, onEdit, userId, onQueueChange }: QueueLocation & {
  can: Can; catalog: Subject[]; onEdit: (questionId: string) => void; userId?: string; onQueueChange?: () => void;
}) {
  const labels = useSupportLabels();
  const { t, lang, formatDate: displayDate, reportReason, reportStatus, priorityText, localize } = useI18n();
  const filter = pickSearch(search, ['status', 'reason', 'priority', 'subjectId', 'from', 'to', 'mine']);
  const questionId = search.get('questionId') ?? undefined;
  const picked = search.get('record');
  const [report, setReport] = useState<ReportRow>();
  const selected = report?.id === picked ? report : undefined;
  const [detailVersion, setDetailVersion] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [term, setTerm] = useState('');
  const [users, setUsers] = useState<UserRow[]>([]);
  const canAssign = can('report.assign');

  // Lift assignees fetch to inbox level so selecting reports doesn't re-fetch every time.
  useEffect(() => {
    if (!canAssign) return;
    const request = new AbortController();
    api<Page<UserRow>>('/admin/assignees?kind=report', { signal: request.signal })
      .then(({ items }) => { if (!request.signal.aborted) setUsers(items); })
      .catch((failure) => { if (!request.signal.aborted) setError(message(failure)); });
    return () => request.abort();
  }, [canAssign]);

  const start = new Date(filter.from + 'T00:00:00');
  const end = new Date(filter.to + 'T23:59:59.999');
  const from = Number.isFinite(start.getTime()) ? start.toISOString() : undefined;
  const to = Number.isFinite(end.getTime()) ? end.toISOString() : undefined;
  const page = usePage<ReportRow>(query('/admin/reports', { ...filter, questionId, from, to }), true);

  useEffect(() => {
    setError('');
    if (!picked) { setReport(undefined); setLoading(false); return; }
    const request = new AbortController();
    setLoading(true);
    void api<ReportRow>('/admin/reports/' + encodeURIComponent(picked), { signal: request.signal })
      .then(value => { if (!request.signal.aborted) setReport(value); })
      .catch(failure => { if (!request.signal.aborted) setError(message(failure)); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [picked, detailVersion]);

  function update(key: string, value: string) { updateSearch({ [key]: value || undefined, record: undefined }); }
  const refreshAll = () => {
    page.refresh();
    if (picked) setDetailVersion((value) => value + 1);
    onQueueChange?.();
  };

  const rawItems = page.data?.items ?? [];
  const items = useMemo(() => {
    const q = term.trim().toLowerCase();
    if (!q) return rawItems;
    return rawItems.filter((row) =>
      row.revision.prompt.toLowerCase().includes(q) ||
      row.reason.toLowerCase().includes(q) ||
      (reportReason[row.reasonCode] ?? row.reasonCode).toLowerCase().includes(q) ||
      row.revision.topic.subject.name.toLowerCase().includes(q) ||
      row.id.toLowerCase().includes(q) ||
      (row.user?.displayName ?? '').toLowerCase().includes(q) ||
      (row.user?.email ?? '').toLowerCase().includes(q),
    );
  }, [rawItems, term, reportReason]);
  const pickedIndex = picked ? items.findIndex((row) => row.id === picked) : -1;

  return <section className="support-inbox register" aria-labelledby="report-title">
    <div className="support-inbox-toolbar queue-toolbar">
      <div className="section-head">
        <h2 id="report-title">{localize("မေးခွန်း တိုင်ကြားချက်များ")}</h2>
        <div className="actions">
          {questionId && <Button variant="outline" size="sm" onClick={() => update('questionId', '')}>{localize("သက်ဆိုင်ရာ စစ်ထုတ်မှု ဖယ်ရန်")}</Button>}
          <Button type="button" variant="outline" size="sm" disabled={page.busy} onClick={refreshAll}>
            <RefreshCw size={14} className={page.busy ? 'animate-spin' : undefined} aria-hidden="true" />
            <span>{lang === 'en' ? 'Refresh' : 'ပြန်စစ်'}</span>
          </Button>
        </div>
      </div>

      <div className="queue-controls">
        <div className="queue-chips" role="group" aria-label={t('statusLabel')}>
          {(['OPEN', 'RESOLVED', 'REJECTED', 'DUPLICATE', ''] as const).map((value) => (
            <button
              key={value || 'all'}
              type="button"
              className="queue-chip"
              aria-pressed={(filter.status ?? '') === value}
              onClick={() => update('status', value)}
            >
              {value ? reportStatus[value] : localize('အားလုံး')}
            </button>
          ))}
        </div>

        <div className="queue-chips" role="group" aria-label={localize('အမြန်စစ်ထုတ်ရန်')}>
          <button
            type="button"
            className="queue-chip"
            aria-pressed={filter.mine === 'true'}
            onClick={() => update('mine', filter.mine === 'true' ? '' : 'true')}
          >
            {labels.mine}
          </button>
          <button
            type="button"
            className="queue-chip"
            aria-pressed={filter.priority === 'HIGH'}
            onClick={() => update('priority', filter.priority === 'HIGH' ? '' : 'HIGH')}
          >
            {priorityText.HIGH}
          </button>
        </div>

        <label className="queue-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={lang === 'en' ? 'Filter loaded reports…' : 'တိုင်ကြားချက် ရှာရန်…'}
            aria-label={lang === 'en' ? 'Filter loaded reports' : 'တိုင်ကြားချက် ရှာရန်'}
          />
          {term && (
            <button type="button" className="queue-search-clear" onClick={() => setTerm('')} aria-label={lang === 'en' ? 'Clear search' : 'ရှင်းရန်'}>
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </label>
      </div>

      <details className="question-more-filters" open={Boolean(filter.reason || filter.subjectId || filter.from || filter.to) || undefined}>
        <summary>{t('moreQuestionFilters')}</summary>
        <div className="filter-grid">
          <Filter label={localize("အကြောင်းရင်း")} options={reportReason} value={filter.reason} onChange={(value) => update('reason', value)} />
          <Filter label={t('subjectLabel')} options={Object.fromEntries(catalog.map((subject) => [subject.id, subject.name]))}
            value={filter.subjectId} onChange={(value) => update('subjectId', value)} />
          <label>{localize("စတင်ရက်")}<input type="date" value={filter.from ?? ''} onChange={(event) => update('from', event.target.value)} /></label>
          <label>{localize("နောက်ဆုံးရက်")}<input type="date" value={filter.to ?? ''} onChange={(event) => update('to', event.target.value)} /></label>
        </div>
      </details>
    </div>

    <div className={picked ? 'report-inbox-grid has-report' : 'report-inbox-grid'}>
      <section className="report-queue" aria-label={localize("မေးခွန်း တိုင်ကြားချက်များ")}>
        <p className="support-queue-status muted" role="status">
          {page.busy && !page.data
            ? t('loading')
            : page.busy
            ? (lang === 'en' ? 'Updating… ' : 'ပြန်စစ်နေပါသည်… ') + `${labels.results} ${items.length}`
            : `${labels.results} ${items.length}${term.trim() ? ` / ${rawItems.length}` : ''}`}
        </p>
        <ul className="support-ticket-list" aria-busy={page.busy}>
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="support-ticket-row"
                aria-current={item.id === picked ? 'true' : undefined}
                onClick={() => updateSearch({ record: item.id })}
              >
                <span className="support-ticket-summary">
                  <strong>{item.revision.prompt}</strong>
                  <span className="muted">
                    {reportReason[item.reasonCode] ?? item.reasonCode}
                    {' · '}
                    {item.revision.topic.subject.name}
                    {item.user ? ' · ' + personLabel(item.user) : ''}
                    {' · '}
                    <time dateTime={item.createdAt}>{displayDate(item.createdAt)}</time>
                  </span>
                </span>
                <span className="support-ticket-meta">
                  <span className={`support-ticket-status ${item.status === 'OPEN' ? 'is-open' : item.status === 'RESOLVED' ? 'is-resolved' : ''}`}>
                    {reportStatus[item.status] ?? item.status}
                  </span>
                  <span className={`priority-badge is-${item.priority.toLowerCase()}`}>
                    {priorityText[item.priority] ?? item.priority}
                  </span>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="support-request-error error">{localize(error)}</p>}
        <div className="support-pagination">
          <PageControls page={page} />
        </div>
      </section>

      {picked && (
        <section className="report-detail stack" aria-label={reportReason[selected?.reasonCode ?? ''] ?? localize("မေးခွန်း တိုင်ကြားချက်များ")}>
          <div className="section-head">
            <Button variant="ghost" size="sm" onClick={() => updateSearch({ record: undefined })}>
              <ArrowLeft size={16} aria-hidden="true" />
              {localize("ပိတ်ရန်")}
            </Button>
            {items.length > 1 && pickedIndex >= 0 && (
              <div className="actions">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pickedIndex <= 0}
                  onClick={() => updateSearch({ record: items[pickedIndex - 1]?.id })}
                  aria-label={labels.previous}
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </Button>
                <span className="muted text-xs">{pickedIndex + 1} / {items.length}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pickedIndex >= items.length - 1}
                  onClick={() => updateSearch({ record: items[pickedIndex + 1]?.id })}
                  aria-label={labels.next}
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
          {loading && !selected && <p role="status">{t('loading')}</p>}
          {selected && (
            <ReportDetail
              key={selected.id + ':' + selected.version}
              report={selected}
              users={users}
              can={can}
              userId={userId}
              onEdit={onEdit}
              onSaved={() => { page.refresh(); setDetailVersion(value => value + 1); onQueueChange?.(); }}
            />
          )}
        </section>
      )}
    </div>
  </section>;
}

function ReportDetail({ report, users, can, userId, onEdit, onSaved }: {
  report: ReportRow; users: UserRow[]; can: Can; userId?: string; onEdit: (id: string) => void; onSaved: () => void;
}) {
  const { lang, localize, formatDate: displayDate, reportReason, reportStatus, priorityText } = useI18n();
  const [snapshot, setSnapshot] = useState<Revision>();
  const [assignee, setAssignee] = useState(report.assigneeId ?? '');
  const [priority, setPriority] = useState(report.priority);
  const [status, setStatus] = useState('RESOLVED');
  const [resolution, setResolution] = useState('');
  const [duplicate, setDuplicate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const questionId = report.revision.questionId;
  const path = '/admin/reports/' + report.id;
  const canAssign = can('report.assign');
  const templates = reportResolutionTemplates[lang];

  async function run(work: () => Promise<unknown>, refresh = true) {
    setBusy(true);
    setError('');
    try { await work(); if (refresh) onSaved(); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  function copyId() {
    void navigator.clipboard?.writeText(report.id).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  }

  return <div className="stack">
    <div className="support-detail-heading">
      <div>
        <h3>{reportReason[report.reasonCode] ?? report.reasonCode}</h3>
        <p className="muted text-xs">
          {displayDate(report.createdAt)} · {report.revision.topic.subject.name} · {localize('မူ')} {report.revision.number}
        </p>
      </div>
      <div className="actions">
        <span className={`priority-badge is-${report.priority.toLowerCase()}`}>{priorityText[report.priority] ?? report.priority}</span>
        <span className={`support-ticket-status ${report.status === 'OPEN' ? 'is-open' : report.status === 'RESOLVED' ? 'is-resolved' : ''}`}>
          {reportStatus[report.status] ?? report.status}
        </span>
      </div>
    </div>

    <div className="inline-box stack">
      <RichText text={report.revision.prompt} />
      <p className="muted text-sm">{report.reason || localize("ထပ်ဆောင်း ရှင်းလင်းချက် မရှိပါ။")}</p>
    </div>

    <dl className="support-detail-context">
      {report.user && (
        <div>
          <dt>{lang === 'en' ? 'Reported by' : 'တိုင်ကြားသူ'}</dt>
          <dd>{personLabel(report.user)}</dd>
        </div>
      )}
      <div>
        <dt>{lang === 'en' ? 'Report ID' : 'တိုင်ကြားချက် ID'}</dt>
        <dd className="flex items-center gap-1.5">
          <code className="muted text-xs">{report.id.slice(0, 13)}…</code>
          <Button type="button" variant="ghost" size="sm" onClick={copyId} aria-label={lang === 'en' ? 'Copy report ID' : 'ID ကူးယူရန်'}>
            {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          </Button>
        </dd>
      </div>
    </dl>

    <div className="actions">
      {can('question.read') && <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(async () => {
        setSnapshot(await api<Revision>('/admin/questions/' + questionId + '/revisions/' + report.revisionId));
      }, false)}>{localize("တိုင်ကြားထားသည့် မူ")}</Button>}
      {can('question.read') && <Button variant="ghost" size="sm" onClick={() => onEdit(questionId)}>{localize("လက်ရှိ မေးခွန်းဖွင့်ရန်")}</Button>}
    </div>
    {snapshot && <div className="inline-box"><RevisionSnapshot revision={snapshot} /></div>}
    {report.resolution && <div className="support-reply"><h4>{localize("ဖြေရှင်းချက်")}</h4><p className="support-message">{report.resolution}</p></div>}
    {report.status === 'OPEN' && canAssign && <form className="inline-box stack" onSubmit={(event) => {
      event.preventDefault();
      void run(() => api(path, { method: 'PATCH', body: { version: report.version, assigneeId: assignee.trim() || null, priority } }));
    }}>
      <div className="support-ticket-controls">
        <label>{localize("တာဝန်ပေးထားသူ")}
          <select value={assignee} onChange={(event) => setAssignee(event.target.value)}>
            <option value="">{localize("တာဝန် မပေးရသေးပါ")}</option>
            {assignee && !users.some((user) => user.id === assignee) && (
              <option value={assignee}>{personLabel(report.assignee, assignee)}</option>
            )}
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.id === userId ? localize("မိမိ") : personLabel(user, user.id)}
              </option>
            ))}
          </select>
        </label>
        <label>{localize("ဦးစားပေး")}<select value={priority} onChange={(event) => setPriority(event.target.value)}>
          {Object.entries(priorityText).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      <div className="actions">
        <Button type="submit" variant="outline" size="sm" disabled={busy}>{localize("တာဝန်နှင့် ဦးစားပေး သိမ်းရန်")}</Button>
        {userId && report.assigneeId !== userId && (
          <Button type="button" variant="ghost" size="sm" disabled={busy}
            onClick={() => void run(() => api(path, { method: 'PATCH', body: { version: report.version, assigneeId: userId, priority } }))}>
            {lang === 'en' ? 'Assign to me' : 'မိမိတာဝန်ယူရန်'}
          </Button>
        )}
      </div>
    </form>}
    {report.status === 'OPEN' && can('report.resolve') && <form className="support-reply stack" onSubmit={(event) => {
      event.preventDefault();
      void run(() => api(path + '/resolve', { method: 'POST', body: {
        version: report.version, status, note: resolution.trim(), duplicateOfId: status === 'DUPLICATE' ? duplicate.trim() : undefined,
      } }));
    }}>
      <div className="quick-reply-chips" role="group" aria-label={lang === 'en' ? 'Quick resolution templates' : 'အမြန်ဖြေရှင်းချက်များ'}>
        {templates.map((tpl, idx) => (
          <button
            key={idx}
            type="button"
            className="quick-reply-chip"
            disabled={busy}
            onClick={() => { setStatus(tpl.status); setResolution(tpl.note); }}
          >
            {reportStatus[tpl.status]}: {tpl.note.length > 34 ? tpl.note.slice(0, 34) + '…' : tpl.note}
          </button>
        ))}
      </div>
      <label>{localize("ဆုံးဖြတ်ချက်")}<select value={status} onChange={(event) => setStatus(event.target.value)}>
        {['RESOLVED', 'REJECTED', 'DUPLICATE'].map((value) => <option key={value} value={value}>{reportStatus[value]}</option>)}
      </select></label>
      {status === 'DUPLICATE' && <label>{localize("မူရင်း တိုင်ကြားချက် ID")}<input required value={duplicate} onChange={(event) => setDuplicate(event.target.value)} /></label>}
      <label>{localize("တိုင်ကြားသူ မြင်ရမည့် ဖြေရှင်းချက်")}<textarea required rows={3} maxLength={1000}
        value={resolution} onChange={(event) => setResolution(event.target.value)} /></label>
      <p className="muted text-xs">
        {lang === 'en'
          ? 'Closing this report automatically notifies the learner in Notifications → My reports.'
          : 'တိုင်ကြားချက်ကို ပိတ်လိုက်ပါက တိုင်ကြားသူ၏ အသိပေးချက်များ → တိုင်ကြားချက်များ တက်ဘ်သို့ အလိုအလျောက် noti ပို့ပေးပါမည်။'}
      </p>
      <Button type="submit" disabled={busy || !resolution.trim()}>{localize("တိုင်ကြားချက် ပိတ်ရန်")}</Button>
    </form>}
    {error && <p role="alert" className="error">{localize(error)}</p>}
    {report.events?.length ? <ol className="timeline">{report.events.map((event) => <li key={event.id}>
      <strong>{event.action}</strong> · {displayDate(event.createdAt)}<br />
      <span>{personLabel(event.actor, event.actorId)}</span>
    </li>)}</ol> : null}
  </div>;
}

const taskStatus: Record<string, string> = {
  ASSIGNED: 'တာဝန်ပေးထားသည်', SUBMITTED: 'စစ်ဆေးဆဲ', CHANGES_REQUESTED: 'ပြင်ဆင်ရန်', APPROVED: 'အတည်ပြုပြီး', CANCELLED: 'ပယ်ဖျက်ပြီး',
};

export function ExplanationDesk({ userId, can, onEdit, search, updateSearch }: QueueLocation & { userId: string; can: Can; onEdit: (id: string) => void }) {
  const { localize } = useI18n();
  const labels = useSupportLabels();
  const mine = search.get('mine') === 'true';
  const page = usePage<ExplanationTask>(query('/admin/explanation-assignments', { mine: mine ? 'true' : undefined }));
  const [changes, setChanges] = useState<Record<string, ExplanationTask>>({});
  return <section className="stack">
    <h2>{localize("ရှင်းလင်းချက်ရေးရန် တာဝန်များ")}</h2>
    <Filter label={labels.assignee} options={{ true: labels.mine }} value={mine ? 'true' : ''}
      onChange={(value) => updateSearch({ mine: value })} />
    {page.data?.items.map((row) => {
      const task = changes[row.id] ?? row;
      return <TaskCard key={task.id + ':' + task.version} task={task} userId={userId} can={can}
        onEdit={onEdit} onSaved={(value) => setChanges((previous) => ({ ...previous, [value.id]: value }))} />;
    })}
    <PageControls page={page} />
  </section>;
}

function TaskCard({ task, userId, can, onEdit, onSaved }: {
  task: ExplanationTask; userId: string; can: Can; onEdit: (id: string) => void; onSaved: (value: ExplanationTask) => void;
}) {
  const { localize, formatDate: displayDate } = useI18n();
  const revision = task.workingRevision;
  const [text, setText] = useState(revision.explanation);
  const [image, setImage] = useState<ImageAsset | null>(revision.explanationImage);
  const [cancelNote, setCancelNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const available = ['ASSIGNED', 'CHANGES_REQUESTED'].includes(task.status);
  const editable = available && task.assigneeId === userId && can('question.explanation.edit');
  const dirty = text !== revision.explanation || (image?.id ?? null) !== revision.explanationImageId;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function change(action: string, fields: Record<string, unknown> = {}) {
    setBusy(true);
    setError('');
    try { onSaved(await api<ExplanationTask>('/admin/explanation-assignments/' + task.id, {
      method: 'PATCH', body: { action, version: task.version, ...fields },
    })); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  return <article className="register stack">
    <div className="section-head"><span className="status">{localize(taskStatus[task.status] ?? task.status)}</span>
      <span className="muted">{localize("မူ")}{' '}{revision.number} · {displayDate(task.updatedAt)}</span></div>
    <p>{task.note}</p>
    <code className="muted">{task.assigneeId}</code>
    <RichText text={revision.prompt} /><AssetPreview image={revision.image} />
    <ol className="answer-preview">{revision.options.map((choice, index) => <li key={index}>{choice.text}{choice.isCorrect ? ' ✓' : ''}</li>)}</ol>
    {(task.decisions ?? revision.decisions)?.filter((decision) => decision.note).map((decision) =>
      <p key={decision.id} className="inline-box">{displayDate(decision.createdAt)} · {decision.note}</p>)}
    {editable ? <>
      <label>{localize("ရှင်းလင်းချက်")}<textarea rows={4} maxLength={8000} value={text} disabled={busy} onChange={(event) => setText(event.target.value)} /></label>
      <UploadField label={localize("ရှင်းလင်းချက်ပုံ")} image={image} change={setImage} />
      <div className="actions">
        <Button variant="outline" aria-pressed={preview} onClick={() => setPreview(!preview)}>{localize("အစမ်းကြည့်ရန်")}</Button>
        <Button variant="outline" disabled={busy || !text.trim() || !dirty}
          onClick={() => void change('save', { explanation: text.trim(), explanationImageId: image?.id ?? null })}>{localize("ရှင်းလင်းချက် သိမ်းရန်")}</Button>
        <Button disabled={busy || dirty || revision.id === task.sourceRevisionId || revision.status !== 'DRAFT'}
          onClick={() => void change('submit')}>{localize("စစ်ဆေးရန် ပို့ရန်")}</Button>
      </div>
      {preview && <RichText text={text} />}
    </> : <><RichText text={revision.explanation} /><AssetPreview image={revision.explanationImage} /></>}
    {available && can('question.explanation.assign') && <details className="inline-box">
      <summary>{localize("တာဝန် ပယ်ဖျက်ရန်")}</summary>
      <label>{localize("အကြောင်းရင်း")}<input value={cancelNote} maxLength={1000} onChange={(event) => setCancelNote(event.target.value)} /></label>
      <Button variant="outline" disabled={busy || !cancelNote.trim()} onClick={() => void change('cancel', { note: cancelNote.trim() })}>{localize("တာဝန် ပယ်ဖျက်ရန်")}</Button>
    </details>}
    {can('question.read') && <Button variant="ghost" className="justify-self-start" onClick={() => onEdit(task.questionId)}>{localize("မေးခွန်းဖွင့်ရန်")}</Button>}
    {error && <p role="alert" className="error">{localize(error)}</p>}
  </article>;
}
