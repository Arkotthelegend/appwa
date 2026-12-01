import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, message, priorityText, query, reportReason, reportStatus, type DirectoryUser, type ExplanationTask, type ImageAsset,
  type Page, type ReportRow, type Revision, type Role, type Subject, type UserRow } from './api';
import { AssetPreview, RichText, UploadField } from './ContentPreview';
import { displayDate, RevisionSnapshot } from './RevisionHistory';
import { Button } from './components/ui/button';
import { pickSearch, type QueueLocation } from './adminLocation';
import { useI18n } from './i18n';
import { useSupportLabels } from './SupportKnowledgeDesk';

type Can = (permission: string) => boolean;

function usePage<T>(path: string) {
  const [data, setData] = useState<Page<T>>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [key, setKey] = useState(0);
  const currentRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    currentRequest.current = abort;
    setBusy(true);
    setData(undefined);
    setError('');
    api<Page<T>>(path, { signal: abort.signal }).then(result => {
      if (!abort.signal.aborted) setData(result);
    }).catch((failure) => {
      if (!abort.signal.aborted) setError(message(failure));
    }).finally(() => { if (!abort.signal.aborted) setBusy(false); });
    return () => abort.abort();
  }, [path, key]);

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
  const { t } = useI18n();
  return <div className="actions">
    {page.busy && <span role="status">{t('loading')}</span>}
    {page.error && <><p role="alert" className="error">{page.error}</p><Button variant="outline" onClick={page.refresh}>{t('retry')}</Button></>}
    {page.data?.next && <Button variant="outline" disabled={page.busy} onClick={() => void page.more()}>{t('loadMoreBtn')}</Button>}
    {!page.busy && page.data?.items.length === 0 && <p className="muted">{emptyText ?? t('noRecords')}</p>}
  </div>;
}

function Filter({ label, options, value, onChange }: {
  label: string; options: Record<string, string>; value?: string; onChange: (value: string) => void;
}) {
  return <label>{label}<select value={value ?? ''} onChange={(event) => onChange(event.target.value)}>
    <option value="">အားလုံး</option>
    {Object.entries(options).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
  </select></label>;
}

export function ReportInbox({ can, catalog, search, updateSearch, onEdit }: QueueLocation & {
  can: Can; catalog: Subject[]; onEdit: (questionId: string) => void;
}) {
  const labels = useSupportLabels();
  const { t, reportReason, reportStatus, priorityText } = useI18n();
  const filter = pickSearch(search, ['status', 'reason', 'priority', 'subjectId', 'from', 'to', 'mine']);
  const questionId = search.get('questionId') ?? undefined;
  const picked = search.get('record');
  const [report, setReport] = useState<ReportRow>();
  const selected = report?.id === picked ? report : undefined;
  const [detailVersion, setDetailVersion] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const start = new Date(filter.from + 'T00:00:00');
  const end = new Date(filter.to + 'T23:59:59.999');
  const from = Number.isFinite(start.getTime()) ? start.toISOString() : undefined;
  const to = Number.isFinite(end.getTime()) ? end.toISOString() : undefined;
  const page = usePage<ReportRow>(query('/admin/reports', { ...filter, questionId, from, to }));

  useEffect(() => {
    setReport(undefined);
    setError('');
    if (!picked) { setLoading(false); return; }
    const request = new AbortController();
    setLoading(true);
    void api<ReportRow>('/admin/reports/' + encodeURIComponent(picked), { signal: request.signal })
      .then(value => { if (!request.signal.aborted) setReport(value); })
      .catch(failure => { if (!request.signal.aborted) setError(message(failure)); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [picked, detailVersion]);

  function update(key: string, value: string) { updateSearch({ [key]: value, record: undefined }); }

  return <section className="stack" aria-labelledby="report-title">
    <div className="section-head"><h2 id="report-title">မေးခွန်း တိုင်ကြားချက်များ</h2>
      {questionId && <Button variant="outline" onClick={() => update('questionId', '')}>သက်ဆိုင်ရာ စစ်ထုတ်မှု ဖယ်ရန်</Button>}</div>
    <div className="register stack">
      <div className="filter-grid">
        <Filter label={labels.assignee} options={{ true: labels.mine }} value={filter.mine} onChange={(value) => update('mine', value)} />
        <Filter label={t('statusLabel')} options={reportStatus} value={filter.status} onChange={(value) => update('status', value)} />
      </div>
      <details className="question-more-filters" open={Boolean(filter.reason || filter.priority || filter.subjectId || filter.from || filter.to) || undefined}>
        <summary>{t('moreQuestionFilters')}</summary>
        <div className="filter-grid">
          <Filter label="အကြောင်းရင်း" options={reportReason} value={filter.reason} onChange={(value) => update('reason', value)} />
          <Filter label="ဦးစားပေး" options={priorityText} value={filter.priority} onChange={(value) => update('priority', value)} />
          <Filter label={t('subjectLabel')} options={Object.fromEntries(catalog.map((subject) => [subject.id, subject.name]))}
            value={filter.subjectId} onChange={(value) => update('subjectId', value)} />
          <label>စတင်ရက်<input type="date" value={filter.from ?? ''} onChange={(event) => update('from', event.target.value)} /></label>
          <label>နောက်ဆုံးရက်<input type="date" value={filter.to ?? ''} onChange={(event) => update('to', event.target.value)} /></label>
        </div>
      </details>
    </div>
    <div className={selected ? 'question-desk with-editor' : 'question-desk'}>
      <div className="register stack">
        <ul className="question-list">{page.data?.items.map((report) => <li key={report.id}>
          <button className="question-row" disabled={loading} aria-current={report.id === selected?.id ? 'true' : undefined}
            onClick={() => updateSearch({ record: report.id })}>
            <span className="row-prompt">{report.revision.prompt}</span>
            <span className="muted">{reportReason[report.reasonCode]} · {report.revision.topic.subject.name} · {priorityText[report.priority]}</span>
            <span className="status">{reportStatus[report.status]}</span>
          </button>
        </li>)}</ul>
        {error && <p role="alert" className="error">{error}</p>}
        <PageControls page={page} />
      </div>
      {selected && <ReportDetail key={selected.id + ':' + selected.version} report={selected} can={can}
        onEdit={onEdit} onClose={() => updateSearch({ record: undefined })}
        onSaved={() => { page.refresh(); setDetailVersion(value => value + 1); }} />}
    </div>
  </section>;
}

function ReportDetail({ report, can, onEdit, onClose, onSaved }: {
  report: ReportRow; can: Can; onEdit: (id: string) => void; onClose: () => void; onSaved: () => void;
}) {
  const [snapshot, setSnapshot] = useState<Revision>();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [assignee, setAssignee] = useState(report.assigneeId ?? '');
  const [priority, setPriority] = useState(report.priority);
  const [status, setStatus] = useState('RESOLVED');
  const [resolution, setResolution] = useState('');
  const [duplicate, setDuplicate] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const questionId = report.revision.questionId;
  const path = '/admin/reports/' + report.id;
  const canAssign = can('report.assign');
  useEffect(() => {
    if (!canAssign) return;
    const request = new AbortController();
    api<Page<UserRow>>('/admin/assignees?kind=report', { signal: request.signal }).then(({ items }) => setUsers(items))
      .catch((failure) => { if (!request.signal.aborted) setError(message(failure)); });
    return () => request.abort();
  }, [canAssign]);
  async function run(work: () => Promise<unknown>, refresh = true) {
    setBusy(true);
    setError('');
    try { await work(); if (refresh) onSaved(); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  return <section className="editor stack">
    <div className="section-head"><h3>{reportReason[report.reasonCode]}</h3><Button variant="ghost" onClick={onClose}>ပိတ်ရန်</Button></div>
    <p>{report.reason || 'ထပ်ဆောင်း ရှင်းလင်းချက် မရှိပါ။'}</p>
    <p className="muted">{displayDate(report.createdAt)} · {reportStatus[report.status]} · မူ {report.revision.number}</p>
    <code className="muted">{report.id}</code>
    <div className="actions">
      {can('question.read') && <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
        setSnapshot(await api<Revision>('/admin/questions/' + questionId + '/revisions/' + report.revisionId));
      }, false)}>တိုင်ကြားထားသည့် မူ</Button>}
      {can('question.read') && <Button variant="ghost" onClick={() => onEdit(questionId)}>လက်ရှိ မေးခွန်းဖွင့်ရန်</Button>}
    </div>
    {snapshot && <div className="inline-box"><RevisionSnapshot revision={snapshot} /></div>}
    {report.resolution && <p><strong>ဖြေရှင်းချက်</strong> {report.resolution}</p>}
    {report.status === 'OPEN' && canAssign && <form className="inline-box stack" onSubmit={(event) => {
      event.preventDefault();
      void run(() => api(path, { method: 'PATCH', body: { version: report.version, assigneeId: assignee.trim() || null, priority } }));
    }}>
      <label>တာဝန်ခံ ID<input list="report-assignees" value={assignee} onChange={(event) => setAssignee(event.target.value)} /></label>
      <datalist id="report-assignees">{users.map((user) => <option key={user.id} value={user.id} />)}</datalist>
      <label>ဦးစားပေး<select value={priority} onChange={(event) => setPriority(event.target.value)}>
        {Object.entries(priorityText).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <Button type="submit" variant="outline" disabled={busy}>တာဝန်နှင့် ဦးစားပေး သိမ်းရန်</Button>
    </form>}
    {report.status === 'OPEN' && can('report.resolve') && <form className="inline-box stack" onSubmit={(event) => {
      event.preventDefault();
      void run(() => api(path + '/resolve', { method: 'POST', body: {
        version: report.version, status, note: resolution.trim(), duplicateOfId: status === 'DUPLICATE' ? duplicate.trim() : undefined,
      } }));
    }}>
      <label>ဆုံးဖြတ်ချက်<select value={status} onChange={(event) => setStatus(event.target.value)}>
        {['RESOLVED', 'REJECTED', 'DUPLICATE'].map((value) => <option key={value} value={value}>{reportStatus[value]}</option>)}
      </select></label>
      {status === 'DUPLICATE' && <label>မူရင်း တိုင်ကြားချက် ID<input required value={duplicate} onChange={(event) => setDuplicate(event.target.value)} /></label>}
      <label>တိုင်ကြားသူ မြင်ရမည့် ဖြေရှင်းချက်<textarea required rows={2} maxLength={1000}
        value={resolution} onChange={(event) => setResolution(event.target.value)} /></label>
      <Button type="submit" disabled={busy || !resolution.trim()}>တိုင်ကြားချက် ပိတ်ရန်</Button>
    </form>}
    {error && <p role="alert" className="error">{error}</p>}
    {report.events?.length ? <ol className="timeline">{report.events.map((event) => <li key={event.id}>
      <strong>{event.action}</strong> · {displayDate(event.createdAt)}<br /><code>{event.actorId}</code>
    </li>)}</ol> : null}
  </section>;
}

const taskStatus: Record<string, string> = {
  ASSIGNED: 'တာဝန်ပေးထားသည်', SUBMITTED: 'စစ်ဆေးဆဲ', CHANGES_REQUESTED: 'ပြင်ဆင်ရန်', APPROVED: 'အတည်ပြုပြီး', CANCELLED: 'ပယ်ဖျက်ပြီး',
};

export function ExplanationDesk({ userId, can, onEdit, search, updateSearch }: QueueLocation & { userId: string; can: Can; onEdit: (id: string) => void }) {
  const labels = useSupportLabels();
  const mine = search.get('mine') === 'true';
  const page = usePage<ExplanationTask>(query('/admin/explanation-assignments', { mine: mine ? 'true' : undefined }));
  const [changes, setChanges] = useState<Record<string, ExplanationTask>>({});
  return <section className="stack">
    <h2>ရှင်းလင်းချက်ရေးရန် တာဝန်များ</h2>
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
    <div className="section-head"><span className="status">{taskStatus[task.status]}</span>
      <span className="muted">မူ {revision.number} · {displayDate(task.updatedAt)}</span></div>
    <p>{task.note}</p>
    <code className="muted">{task.assigneeId}</code>
    <RichText text={revision.prompt} /><AssetPreview image={revision.image} />
    <ol className="answer-preview">{revision.options.map((choice, index) => <li key={index}>{choice.text}{choice.isCorrect ? ' ✓' : ''}</li>)}</ol>
    {(task.decisions ?? revision.decisions)?.filter((decision) => decision.note).map((decision) =>
      <p key={decision.id} className="inline-box">{displayDate(decision.createdAt)} · {decision.note}</p>)}
    {editable ? <>
      <label>ရှင်းလင်းချက်<textarea rows={4} maxLength={8000} value={text} disabled={busy} onChange={(event) => setText(event.target.value)} /></label>
      <UploadField label="ရှင်းလင်းချက်ပုံ" image={image} change={setImage} />
      <div className="actions">
        <Button variant="outline" aria-pressed={preview} onClick={() => setPreview(!preview)}>အစမ်းကြည့်ရန်</Button>
        <Button variant="outline" disabled={busy || !text.trim() || !dirty}
          onClick={() => void change('save', { explanation: text.trim(), explanationImageId: image?.id ?? null })}>ရှင်းလင်းချက် သိမ်းရန်</Button>
        <Button disabled={busy || dirty || revision.id === task.sourceRevisionId || revision.status !== 'DRAFT'}
          onClick={() => void change('submit')}>စစ်ဆေးရန် ပို့ရန်</Button>
      </div>
      {preview && <RichText text={text} />}
    </> : <><RichText text={revision.explanation} /><AssetPreview image={revision.explanationImage} /></>}
    {available && can('question.explanation.assign') && <details className="inline-box">
      <summary>တာဝန် ပယ်ဖျက်ရန်</summary>
      <label>အကြောင်းရင်း<input value={cancelNote} maxLength={1000} onChange={(event) => setCancelNote(event.target.value)} /></label>
      <Button variant="outline" disabled={busy || !cancelNote.trim()} onClick={() => void change('cancel', { note: cancelNote.trim() })}>တာဝန် ပယ်ဖျက်ရန်</Button>
    </details>}
    {can('question.read') && <Button variant="ghost" className="justify-self-start" onClick={() => onEdit(task.questionId)}>မေးခွန်းဖွင့်ရန်</Button>}
    {error && <p role="alert" className="error">{error}</p>}
  </article>;
}

const grantable = ['SUPER_ADMIN', 'CONTENT_MANAGER', 'QUESTION_WRITER', 'EXPLANATION_WRITER', 'REVIEWER', 'COMPETITION_MANAGER',
  'PAYMENT_REVIEWER', 'SUPPORT_AGENT'];
export function People({ userId, search, updateSearch }: QueueLocation & { userId: string }) {
  const { t } = useI18n();
  const adminsOnly = search.get('admins') === 'true';
  const [roles, setRoles] = useState<Role[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    api<Role[]>('/admin/roles', { signal: abort.signal }).then(setRoles)
      .catch((failure) => { if (!abort.signal.aborted) setError(message(failure)); });
    return () => abort.abort();
  }, []);
  return <section className="stack">
    {error && <p className="error" role="alert">{error}</p>}
    <details className="inline-box"><summary>{t('rolePermissions')}</summary>
      <dl className="metadata">{roles.map((role) => <div key={role.code}><dt>{role.code}</dt>
        <dd>{role.permissions.map((permission) => permission.permissionCode).join(', ')}</dd></div>)}</dl>
    </details>
    <div className="actions" role="group" aria-label={t('accountFilter')}>
      <Button variant={adminsOnly ? 'outline' : 'subtle'} aria-pressed={!adminsOnly}
        onClick={() => updateSearch({ admins: undefined })}>{t('allAccounts')}</Button>
      <Button variant={adminsOnly ? 'subtle' : 'outline'} aria-pressed={adminsOnly}
        onClick={() => updateSearch({ admins: 'true' })}>{t('adminsOnly')}</Button>
    </div>
    <AccountDirectory key={String(adminsOnly)} adminsOnly={adminsOnly} userId={userId} />
  </section>;
}

function AccountDirectory({ adminsOnly, userId }: { adminsOnly: boolean; userId: string }) {
  const { t } = useI18n();
  const page = usePage<DirectoryUser>(adminsOnly ? '/admin/users?admins=true' : '/admin/users');
  return <>
    {page.data?.items.map((user) => <UserRoles key={user.id} user={user} self={user.id === userId}
      onRemoved={adminsOnly ? page.refresh : undefined} />)}
    <PageControls page={page} emptyText={t('noAccounts')} />
  </>;
}

function UserRoles({ user, self, onRemoved }: { user: DirectoryUser; self: boolean; onRemoved?: () => void }) {
  const { t, formatDate } = useI18n();
  const [assigned, setAssigned] = useState(user.roles);
  const [role, setRole] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const path = '/admin/users/' + user.id + '/roles';
  async function change(grant: boolean, code: string) {
    setBusy(true);
    setError('');
    try {
      const result = await api<{ roles: UserRow['roles'] }>(grant ? path : path + '/' + code, {
        method: grant ? 'POST' : 'DELETE', body: grant ? { roleCode: code } : undefined,
      });
      setAssigned(result.roles);
      setRole('');
      if (!result.roles.length) onRemoved?.();
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  return <article className="register stack">
    <div className="account-identity">
      <h2 className="font-semibold">{user.displayName ?? t('noAccountName')}</h2>
      <p>{user.email ?? <span className="muted">{t('noAccountEmail')}</span>}</p>
      <p className="muted"><code>{user.id}</code> · <time dateTime={user.createdAt}>{formatDate(user.createdAt)}</time></p>
    </div>
    <div className="actions">{assigned.map(({ roleCode }) => self ? <span className="status" key={roleCode}>{roleCode}</span>
      : <Button variant="outline" disabled={busy} key={roleCode} onClick={() => {
        if (window.confirm(t('confirmRevokeRole', { role: roleCode }))) void change(false, roleCode);
      }}>{t('revokeRole', { role: roleCode })}</Button>)}</div>
    {!self && <form className="actions" onSubmit={(event: FormEvent) => { event.preventDefault(); if (role) void change(true, role); }}>
      <label>{t('newRole')}<select value={role} onChange={(event) => setRole(event.target.value)}>
        <option value="">{t('chooseRole')}</option>{grantable.filter((code) => !assigned.some(({ roleCode }) => roleCode === code))
          .map((code) => <option key={code}>{code}</option>)}
      </select></label><Button type="submit" disabled={busy || !role}>{t('grantRole')}</Button>
    </form>}
    {error && <p className="error" role="alert">{error}</p>}
  </article>;
}

type Audit = { id: string; actorId: string; action: string; entity: string; entityId: string; createdAt: string };
export function AuditLog() {
  const page = usePage<Audit>('/admin/audit-logs');
  return <section className="stack">
    <ol className="register timeline">{page.data?.items.map((entry) => <li key={entry.id}>
      <strong>{entry.action}</strong> · {displayDate(entry.createdAt)}
      <p><code>{entry.entity} {entry.entityId}</code></p><p className="muted"><code>{entry.actorId}</code></p>
    </li>)}</ol>
    <PageControls page={page} />
  </section>;
}
