import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Send } from 'lucide-react';
import { api, message, personLabel, query, type PersonSummary, type Subject } from './api';
import { type QueueLocation } from './adminLocation';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';
import { SupportAiDesk, SupportKnowledgeDesk, ticketStates, useSupportLabels, type TicketState } from './SupportKnowledgeDesk';
import { ReportInbox } from './WorkflowPanels';

type TicketRow = {
  id: string;
  category: string;
  message: string;
  createdAt: string;
  assignedToId: string | null;
  status: TicketState;
  user?: PersonSummary | null;
  assignedTo?: PersonSummary | null;
};
type Ticket = TicketRow & {
  userId: string;
  response: string | null;
  access?: string;
  reviewStatus?: string | null;
  version: number;
};
type StaffMember = { id: string; displayName: string | null; email: string | null };
type Page = { items: TicketRow[]; next: number | null };

function useTicketData<T>(path: string | undefined, revision: number) {
  const key = path && path + '#' + revision;
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!key || !path) return;
    const controller = new AbortController();
    setResult(undefined);
    void api<T>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data });
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setResult({ key, error: message(failure) });
      });
    return () => controller.abort();
  }, [key, path]);
  return key && result?.key === key ? result : undefined;
}

type DeskProps = QueueLocation & {
  userId: string;
  can?: (permission: string) => boolean;
  catalog?: Subject[];
  onEditQuestion?: (questionId: string) => void;
  canSupport?: boolean;
  canReports?: boolean;
  forcedView?: 'reports';
};

export function SupportDesk(props: DeskProps) {
  const { lang } = useI18n();
  const labels = useSupportLabels();
  const canSupport = props.canSupport ?? true;
  const canReports = props.canReports ?? false;
  const requested = props.forcedView ?? props.search.get('view');
  const defaultView = canSupport ? 'inbox' : 'reports';
  const view =
    requested === 'knowledge' && canSupport
      ? 'knowledge'
      : requested === 'ai' && canSupport
      ? 'ai'
      : requested === 'reports' && canReports
      ? 'reports'
      : defaultView;
  const [visited, setVisited] = useState(() => new Set([view]));
  useEffect(() => {
    setVisited((current) => (current.has(view) ? current : new Set([...current, view])));
  }, [view]);

  const tabs = [
    ...(canSupport ? ([['inbox', labels.inbox]] as const) : []),
    ...(canReports ? ([['reports', lang === 'en' ? 'Question reports' : 'မေးခွန်း တိုင်ကြားချက်များ']] as const) : []),
    ...(canSupport
      ? ([
          ['knowledge', labels.title],
          ['ai', labels.aiSettings],
        ] as const)
      : []),
  ];

  return (
    <section className="stack">
      <div className="desk-tabs" role="group" aria-label={labels.workspace}>
        {tabs.map(([id, label]) => (
          <button
            type="button"
            key={id}
            aria-current={view === id ? 'page' : undefined}
            onClick={() => props.updateSearch({ view: id === defaultView ? undefined : id, record: undefined, offset: undefined })}
          >
            {label}
          </button>
        ))}
      </div>
      {canSupport && (view === 'knowledge' || visited.has('knowledge')) && (
        <div hidden={view !== 'knowledge'}>
          <SupportKnowledgeDesk />
        </div>
      )}
      {canSupport && (view === 'ai' || visited.has('ai')) && (
        <div hidden={view !== 'ai'}>
          <SupportAiDesk />
        </div>
      )}
      {canSupport && (view === 'inbox' || visited.has('inbox')) && (
        <div hidden={view !== 'inbox'}>
          <TicketInbox {...props} />
        </div>
      )}
      {canReports && view === 'reports' && props.can && props.catalog && props.onEditQuestion && (
        <ReportInbox
          search={props.search}
          updateSearch={props.updateSearch}
          can={props.can}
          catalog={props.catalog}
          userId={props.userId}
          onEdit={props.onEditQuestion}
        />
      )}
    </section>
  );
}

function TicketInbox({ search, updateSearch, userId }: DeskProps) {
  const { t, formatDate } = useI18n();
  const labels = useSupportLabels();
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const status = ticketStates.find((value) => value === search.get('status')) ?? '';
  const assignment = search.get('assignment');
  const filterAssignment = assignment === 'mine' || assignment === 'unassigned' ? assignment : '';
  const offset = Math.max(0, Math.min(10_000, Number.parseInt(search.get('offset') ?? '0', 10) || 0));
  const picked = search.get('record') ?? undefined;
  const detailPanel = useRef<HTMLElement>(null);
  const previousPick = useRef(picked);
  useEffect(() => {
    if (picked) detailPanel.current?.focus();
    else if (previousPick.current) document.getElementById('support-ticket-' + previousPick.current)?.focus();
    previousPick.current = picked;
  }, [picked]);
  const list = useTicketData<Page>(
    query('/admin/support/tickets', {
      status,
      assignment: filterAssignment,
      summary: 'true',
      offset: String(offset),
    }),
    revision,
  );
  const detail = useTicketData<Ticket>(picked ? '/admin/support/tickets/' + encodeURIComponent(picked) : undefined, revision);
  const retry = () => setRevision((value) => value + 1);
  const disabled = !list?.data || saving;
  const items = list?.data?.items ?? [];
  const changeFilter = (key: string, value: string) => updateSearch({ [key]: value, offset: undefined, record: undefined });

  return (
    <section className="support-inbox register" aria-labelledby="ticket-inbox-heading">
      <div className="support-inbox-toolbar">
        <h2 id="ticket-inbox-heading">{labels.inbox}</h2>
        <div className="support-filters">
          <label>
            {labels.ticketStatus}
            <select value={status} disabled={saving} onChange={(event) => changeFilter('status', event.target.value)}>
              <option value="">{labels.all}</option>
              {ticketStates.map((value) => (
                <option key={value} value={value}>
                  {labels.states[value]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {labels.assignee}
            <select value={filterAssignment} disabled={saving} onChange={(event) => changeFilter('assignment', event.target.value)}>
              <option value="">{labels.allAssignments}</option>
              <option value="mine">{labels.mine}</option>
              <option value="unassigned">{labels.unassigned}</option>
            </select>
          </label>
        </div>
      </div>
      <div className={picked ? 'support-inbox-grid has-ticket' : 'support-inbox-grid'}>
        <section className="support-queue" aria-label={labels.inbox}>
          <p className="support-queue-status muted" role="status">
            {!list ? t('loading') : list.data ? labels.results + ' ' + items.length : null}
          </p>
          {list?.error && (
            <div className="stack support-request-error">
              <p role="alert">{list.error}</p>
              <Button variant="outline" onClick={retry}>
                {t('retry')}
              </Button>
            </div>
          )}
          {list?.data && !items.length && <p className="support-queue-status">{t('noTickets')}</p>}
          <ul className="support-ticket-list" aria-busy={!list}>
            {items.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  id={'support-ticket-' + row.id}
                  className="support-ticket-row"
                  aria-current={picked === row.id ? 'true' : undefined}
                  disabled={disabled}
                  onClick={() => updateSearch({ record: row.id })}
                >
                  <span className="support-ticket-summary">
                    <strong>{row.message}</strong>
                    <span className="muted">
                      {row.user ? personLabel(row.user) + ' · ' : ''}
                      {labels.categories[row.category] ?? row.category}
                      {' · '}
                      <time dateTime={row.createdAt}>{formatDate(row.createdAt)}</time>
                    </span>
                  </span>
                  <span className="support-ticket-meta">
                    <TicketStatus status={row.status} />
                    <span className="muted" title={row.assignedToId ?? undefined}>
                      {row.assignedToId === userId
                        ? labels.mine
                        : row.assignedToId
                        ? `${labels.assigned} ${personLabel(row.assignedTo, row.assignedToId)}`
                        : labels.unassigned}
                    </span>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {(offset > 0 || list?.data?.next != null) && (
            <div className="support-pagination actions">
              <Button
                variant="outline"
                disabled={!offset || disabled}
                onClick={() => updateSearch({ offset: String(Math.max(0, offset - 20)), record: undefined })}
              >
                {labels.previous}
              </Button>
              <Button
                variant="outline"
                disabled={list?.data?.next == null || disabled}
                onClick={() => updateSearch({ offset: String(list?.data?.next), record: undefined })}
              >
                {labels.next}
              </Button>
            </div>
          )}
        </section>
        {picked && (
          <section className="support-detail stack" aria-label={labels.ticketDetails} ref={detailPanel} tabIndex={-1}>
            <Button variant="ghost" size="sm" disabled={saving} className="self-start" onClick={() => updateSearch({ record: undefined })}>
              <ArrowLeft size={16} aria-hidden="true" />
              {labels.backToInbox}
            </Button>
            {!detail && <p role="status">{t('loading')}</p>}
            {detail?.error && (
              <>
                <p role="alert">{detail.error}</p>
                <Button variant="outline" onClick={retry}>
                  {t('retry')}
                </Button>
              </>
            )}
            {detail?.data && <TicketDetail key={picked} row={detail.data} userId={userId} disabled={saving} setSaving={setSaving} refresh={retry} />}
          </section>
        )}
      </div>
    </section>
  );
}

function TicketStatus({ status }: { status: TicketState }) {
  const labels = useSupportLabels();
  return <span className={'support-ticket-status is-' + status.toLowerCase()}>{labels.states[status]}</span>;
}

function TicketDetail({
  row,
  userId,
  disabled,
  setSaving,
  refresh,
}: {
  row: Ticket;
  userId: string;
  disabled: boolean;
  setSaving: (value: boolean) => void;
  refresh: () => void;
}) {
  const labels = useSupportLabels();
  const { formatDate, t, lang, localize } = useI18n();
  const [reply, setReply] = useState<{ requestId: string; text: string }>();
  const [error, setError] = useState('');
  const [agents, setAgents] = useState<StaffMember[]>();
  useEffect(() => {
    const controller = new AbortController();
    void api<StaffMember[]>('/admin/support/staff', { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setAgents(value);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(message(failure));
      });
    return () => controller.abort();
  }, []);

  async function save(path: string, method: string, body: unknown) {
    if (disabled) return;
    setSaving(true);
    setError('');
    try {
      await api(path, { method, body });
      if (method === 'POST') setReply(undefined);
      refresh();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setSaving(false);
    }
  }

  const path = '/admin/support/tickets/' + encodeURIComponent(row.id);
  return (
    <>
      <div className="support-detail-heading">
        <div>
          <h3>{labels.categories[row.category] ?? row.category}</h3>
          <time className="muted" dateTime={row.createdAt}>
            {formatDate(row.createdAt)}
          </time>
        </div>
        <TicketStatus status={row.status} />
      </div>
      <p className="support-message">{row.message}</p>
      <dl className="support-detail-context">
        <div>
          <dt>{lang === 'en' ? 'Learner' : 'သင်ယူသူ'}</dt>
          <dd>
            {personLabel(row.user, row.userId)} <code className="muted text-xs">{row.userId.slice(0, 8)}</code>
          </dd>
        </div>
        {row.access && (
          <div>
            <dt>{t('accessLevel')}</dt>
            <dd>{row.access}</dd>
          </div>
        )}
        {row.reviewStatus && (
          <div>
            <dt>{labels.reviewStatus}</dt>
            <dd>{row.reviewStatus}</dd>
          </div>
        )}
      </dl>
      {error && (
        <p role="alert" className="banner">
          {localize(error)}
        </p>
      )}
      {!row.assignedToId && row.status !== 'RESOLVED' && (
        <div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() =>
              void save(path, 'PATCH', {
                status: row.status === 'OPEN' ? 'IN_PROGRESS' : row.status,
                assignedToId: userId,
                version: row.version,
              })
            }
          >
            {lang === 'en' ? 'Claim ticket' : 'မိမိတာဝန်ယူရန်'}
          </Button>
        </div>
      )}
      <TicketControls
        key={row.version}
        row={row}
        agents={agents}
        userId={userId}
        disabled={disabled || Boolean(reply)}
        save={(status, assignedToId) => void save(path, 'PATCH', { status, assignedToId, version: row.version })}
      />
      {row.response ? (
        <div className="support-reply">
          <h4>{t('responseLabel')}</h4>
          <p className="support-message">{row.response}</p>
        </div>
      ) : row.status === 'RESOLVED' || (row.assignedToId && row.assignedToId !== userId) ? null : reply ? (
        <form
          className="support-reply stack"
          onSubmit={(event) => {
            event.preventDefault();
            if (reply.text.trim()) void save(path + '/reply', 'POST', { requestId: reply.requestId, response: reply.text.trim() });
          }}
        >
          <label>
            {t('replyInputLabel')}
            <textarea
              rows={4}
              required
              maxLength={1000}
              value={reply.text}
              onChange={(event) => setReply({ ...reply, text: event.target.value })}
            />
          </label>
          <div className="actions">
            <Button type="submit" disabled={disabled || !reply.text.trim()}>
              <Send size={16} aria-hidden="true" />
              {t('sendReplyBtn')}
            </Button>
            <Button type="button" variant="ghost" disabled={disabled} onClick={() => setReply(undefined)}>
              {t('cancelBtn')}
            </Button>
          </div>
        </form>
      ) : (
        <Button className="self-start" disabled={disabled} onClick={() => setReply({ requestId: crypto.randomUUID(), text: '' })}>
          {t('replyBtn')}
        </Button>
      )}
    </>
  );
}

function TicketControls({
  row,
  agents,
  userId,
  disabled,
  save,
}: {
  row: Ticket;
  agents?: StaffMember[];
  userId: string;
  disabled: boolean;
  save: (status: TicketState, assignedToId: string | null) => void;
}) {
  const labels = useSupportLabels();
  const [assigned, setAssigned] = useState(row.assignedToId ?? '');
  const [status, setStatus] = useState(row.status);
  return (
    <form
      className="support-ticket-controls"
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled) save(status, assigned || null);
      }}
    >
      <label>
        {labels.ticketStatus}
        <select value={status} disabled={disabled || Boolean(row.response)} onChange={(event) => setStatus(event.target.value as TicketState)}>
          {ticketStates.map((value) => (
            <option key={value} value={value}>
              {labels.states[value]}
            </option>
          ))}
        </select>
      </label>
      <label>
        {labels.assignee}
        <select value={assigned} disabled={disabled || !agents} onChange={(event) => setAssigned(event.target.value)}>
          <option value="">{labels.unassigned}</option>
          {assigned && !agents?.some((agent) => agent.id === assigned) && (
            <option value={assigned}>{personLabel(row.assignedTo, assigned)}</option>
          )}
          {agents?.map((agent) => (
            <option key={agent.id} value={agent.id}>
              {agent.id === userId ? labels.mine : personLabel(agent, agent.id)}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" size="sm" variant="outline" disabled={disabled || (status === row.status && assigned === (row.assignedToId ?? ''))}>
        {labels.update}
      </Button>
    </form>
  );
}
