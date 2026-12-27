import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw, Search, Send, X } from 'lucide-react';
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

function useTicketData<T>(path: string | undefined, revision: number, keepPrevious = false) {
  const key = path && path + '#' + revision;
  const [result, setResult] = useState<{ key: string; path: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!key || !path) return;
    const controller = new AbortController();
    void api<T>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, path, data });
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setResult((prev) => ({
            key,
            path,
            data: keepPrevious && prev?.path === path ? prev.data : undefined,
            error: message(failure),
          }));
        }
      });
    return () => controller.abort();
  }, [key, path, keepPrevious]);

  const exact = key && result?.key === key ? result : undefined;
  if (exact) return { data: exact.data, error: exact.error, loading: false };
  const stale = keepPrevious && path && result?.path === path ? result.data : undefined;
  return { data: stale, error: undefined, loading: true };
}

type DeskProps = QueueLocation & {
  userId: string;
  can?: (permission: string) => boolean;
  catalog?: Subject[];
  onEditQuestion?: (questionId: string) => void;
  canSupport?: boolean;
  canReports?: boolean;
  forcedView?: 'reports';
  openTickets?: number | null;
  openReports?: number | null;
  onQueueChange?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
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

  const tabs: { id: string; label: string; badge?: number | null }[] = [
    ...(canSupport ? [{ id: 'inbox', label: labels.inbox, badge: props.openTickets }] : []),
    ...(canReports
      ? [{ id: 'reports', label: lang === 'en' ? 'Question reports' : 'မေးခွန်း တိုင်ကြားချက်များ', badge: props.openReports }]
      : []),
    ...(canSupport
      ? [
          { id: 'knowledge', label: labels.title },
          { id: 'ai', label: labels.aiSettings },
        ]
      : []),
  ];

  return (
    <section className="stack">
      <div className="desk-tabs" role="group" aria-label={labels.workspace}>
        {tabs.map(({ id, label, badge }) => (
          <button
            type="button"
            key={id}
            aria-current={view === id ? 'page' : undefined}
            onClick={() => props.updateSearch({ view: id === defaultView ? undefined : id, record: undefined, offset: undefined })}
          >
            <span>{label}</span>
            {badge != null && badge > 0 && <span className="desk-tab-badge">{badge > 99 ? '99+' : badge}</span>}
          </button>
        ))}
      </div>
      {canSupport && (view === 'knowledge' || visited.has('knowledge')) && (
        <div hidden={view !== 'knowledge'}>
          <SupportKnowledgeDesk onDirtyChange={props.onDirtyChange} />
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
      {canReports && (view === 'reports' || visited.has('reports')) && props.can && props.catalog && props.onEditQuestion && (
        <div hidden={view !== 'reports'}>
          <ReportInbox
            search={props.search}
            updateSearch={props.updateSearch}
            can={props.can}
            catalog={props.catalog}
            userId={props.userId}
            onEdit={props.onEditQuestion}
            onQueueChange={props.onQueueChange}
          />
        </div>
      )}
    </section>
  );
}

const ticketReplyTemplates = {
  en: [
    'Thank you for reaching out. We have checked your account and updated your request.',
    'Please update to the latest version of Reed and try again. Let us know if the issue continues.',
    'We received your message and are reviewing this with our team. Thank you for your patience.',
  ],
  my: [
    'ဆက်သွယ်ပေးတဲ့အတွက် ကျေးဇူးတင်ပါတယ်။ သင့်အကောင့်ကို စစ်ဆေးပြီး ဆောင်ရွက်ပေးထားပါတယ်။',
    'Reed ဗားရှင်းအသစ်ကို အပ်ဒိတ်လုပ်ပြီး ပြန်စမ်းကြည့်ပါ။ ဆက်ဖြစ်နေရင် ထပ်မံအကြောင်းကြားပေးပါ။',
    'သင့်တောင်းဆိုချက်ကို လက်ခံရရှိပြီး အဖွဲ့မှ စစ်ဆေးဆောင်ရွက်နေပါတယ်။ ခဏစောင့်ပေးတဲ့အတွက် ကျေးဇူးတင်ပါတယ်။',
  ],
} as const;

function TicketInbox({ search, updateSearch, userId, onQueueChange }: DeskProps) {
  const { t, lang, formatDate } = useI18n();
  const labels = useSupportLabels();
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [term, setTerm] = useState('');
  const [agents, setAgents] = useState<StaffMember[]>();
  const [agentsError, setAgentsError] = useState('');

  // Lift staff list fetch to inbox level so clicking tickets doesn't re-fetch it every time.
  useEffect(() => {
    const controller = new AbortController();
    void api<StaffMember[]>('/admin/support/staff', { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setAgents(value);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setAgentsError(message(failure));
      });
    return () => controller.abort();
  }, []);

  const status = ticketStates.find((value) => value === search.get('status')) ?? '';
  const assignment = search.get('assignment');
  const filterAssignment = assignment === 'mine' || assignment === 'unassigned' ? assignment : '';
  const offset = Math.max(0, Math.min(10_000, Number.parseInt(search.get('offset') ?? '0', 10) || 0));
  const picked = search.get('record') ?? undefined;
  const detailPanel = useRef<HTMLElement>(null);
  const previousPick = useRef(picked);
  useEffect(() => {
    if (picked && !previousPick.current) detailPanel.current?.focus();
    else if (!picked && previousPick.current) document.getElementById('support-ticket-' + previousPick.current)?.focus();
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
    true,
  );
  const detail = useTicketData<Ticket>(picked ? '/admin/support/tickets/' + encodeURIComponent(picked) : undefined, revision);

  const retry = () => {
    setRevision((value) => value + 1);
    onQueueChange?.();
  };
  const disabled = saving;
  const rawItems = list.data?.items ?? [];
  const items = useMemo(() => {
    const q = term.trim().toLowerCase();
    if (!q) return rawItems;
    return rawItems.filter((row) => {
      const cat = (labels.categories[row.category] ?? row.category).toLowerCase();
      return (
        row.message.toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q) ||
        cat.includes(q) ||
        (row.user?.displayName ?? '').toLowerCase().includes(q) ||
        (row.user?.email ?? '').toLowerCase().includes(q)
      );
    });
  }, [rawItems, term, labels.categories]);

  const pickedIndex = picked ? items.findIndex((row) => row.id === picked) : -1;
  const changeFilter = (key: string, value: string) => updateSearch({ [key]: value || undefined, offset: undefined, record: undefined });

  return (
    <section className="support-inbox register" aria-labelledby="ticket-inbox-heading">
      <div className="support-inbox-toolbar queue-toolbar">
        <div className="section-head">
          <h2 id="ticket-inbox-heading">{labels.inbox}</h2>
          <Button type="button" variant="outline" size="sm" disabled={saving || list.loading} onClick={retry}>
            <RefreshCw size={14} className={list.loading ? 'animate-spin' : undefined} aria-hidden="true" />
            <span>{lang === 'en' ? 'Refresh' : 'ပြန်စစ်'}</span>
          </Button>
        </div>

        <div className="queue-controls">
          <div className="queue-chips" role="group" aria-label={labels.ticketStatus}>
            {(['OPEN', 'IN_PROGRESS', 'RESOLVED', ''] as const).map((value) => (
              <button
                key={value || 'all'}
                type="button"
                className="queue-chip"
                aria-pressed={status === value}
                disabled={saving}
                onClick={() => changeFilter('status', value)}
              >
                {value ? labels.states[value] : labels.all}
              </button>
            ))}
          </div>

          <div className="queue-chips" role="group" aria-label={labels.assignee}>
            {([
              ['', labels.allAssignments],
              ['unassigned', labels.unassigned],
              ['mine', labels.mine],
            ] as const).map(([value, text]) => (
              <button
                key={value || 'all-assign'}
                type="button"
                className="queue-chip"
                aria-pressed={filterAssignment === value}
                disabled={saving}
                onClick={() => changeFilter('assignment', value)}
              >
                {text}
              </button>
            ))}
          </div>

          <label className="queue-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder={lang === 'en' ? 'Filter loaded tickets…' : 'စာရင်းထဲမှ ရှာရန်…'}
              aria-label={lang === 'en' ? 'Filter loaded tickets' : 'စာရင်းထဲမှ ရှာရန်'}
            />
            {term && (
              <button type="button" className="queue-search-clear" onClick={() => setTerm('')} aria-label={lang === 'en' ? 'Clear search' : 'ရှင်းရန်'}>
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </label>
        </div>
      </div>

      <div className={picked ? 'support-inbox-grid has-ticket' : 'support-inbox-grid'}>
        <section className="support-queue" aria-label={labels.inbox}>
          <p className="support-queue-status muted" role="status">
            {list.loading && !list.data
              ? t('loading')
              : list.loading
              ? (lang === 'en' ? 'Updating… ' : 'ပြန်စစ်နေပါသည်… ') + `${labels.results} ${items.length}`
              : `${labels.results} ${items.length}${term.trim() ? ` / ${rawItems.length}` : ''}`}
          </p>
          {list.error && (
            <div className="stack support-request-error">
              <p role="alert">{list.error}</p>
              <Button variant="outline" onClick={retry}>
                {t('retry')}
              </Button>
            </div>
          )}
          {list.data && !items.length && (
            <p className="support-queue-status muted">
              {term.trim() ? (lang === 'en' ? 'No tickets match your filter.' : 'ရှာဖွေမှုနှင့် ကိုက်ညီသော တောင်းဆိုမှု မရှိပါ။') : t('noTickets')}
            </p>
          )}
          <ul className="support-ticket-list" aria-busy={list.loading}>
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
          {(offset > 0 || list.data?.next != null) && (
            <div className="support-pagination actions">
              <Button
                variant="outline"
                disabled={!offset || disabled || list.loading}
                onClick={() => updateSearch({ offset: String(Math.max(0, offset - 20)), record: undefined })}
              >
                {labels.previous}
              </Button>
              <Button
                variant="outline"
                disabled={list.data?.next == null || disabled || list.loading}
                onClick={() => updateSearch({ offset: String(list.data?.next), record: undefined })}
              >
                {labels.next}
              </Button>
            </div>
          )}
        </section>

        {picked && (
          <section className="support-detail stack" aria-label={labels.ticketDetails} ref={detailPanel} tabIndex={-1}>
            <div className="section-head">
              <Button variant="ghost" size="sm" disabled={saving} onClick={() => updateSearch({ record: undefined })}>
                <ArrowLeft size={16} aria-hidden="true" />
                {labels.backToInbox}
              </Button>
              {items.length > 1 && pickedIndex >= 0 && (
                <div className="actions">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving || pickedIndex <= 0}
                    onClick={() => updateSearch({ record: items[pickedIndex - 1]?.id })}
                    aria-label={labels.previous}
                  >
                    <ChevronLeft size={15} aria-hidden="true" />
                  </Button>
                  <span className="muted text-xs">
                    {pickedIndex + 1} / {items.length}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving || pickedIndex >= items.length - 1}
                    onClick={() => updateSearch({ record: items[pickedIndex + 1]?.id })}
                    aria-label={labels.next}
                  >
                    <ChevronRight size={15} aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
            {detail.loading && !detail.data && <p role="status">{t('loading')}</p>}
            {detail.error && (
              <>
                <p role="alert">{detail.error}</p>
                <Button variant="outline" onClick={retry}>
                  {t('retry')}
                </Button>
              </>
            )}
            {detail.data && (
              <TicketDetail
                key={picked}
                row={detail.data}
                agents={agents}
                agentsError={agentsError}
                userId={userId}
                disabled={saving}
                setSaving={setSaving}
                refresh={retry}
              />
            )}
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
  agents,
  agentsError,
  userId,
  disabled,
  setSaving,
  refresh,
}: {
  row: Ticket;
  agents?: StaffMember[];
  agentsError: string;
  userId: string;
  disabled: boolean;
  setSaving: (value: boolean) => void;
  refresh: () => void;
}) {
  const labels = useSupportLabels();
  const { formatDate, t, lang, localize } = useI18n();
  const [reply, setReply] = useState<{ requestId: string; text: string }>();
  const [error, setError] = useState('');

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
  const templates = ticketReplyTemplates[lang];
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
      {(error || agentsError) && (
        <p role="alert" className="banner">
          {localize(error || agentsError)}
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
          <div className="quick-reply-chips" role="group" aria-label={lang === 'en' ? 'Quick reply templates' : 'အမြန်ပြန်စာများ'}>
            {templates.map((template, index) => (
              <button
                key={index}
                type="button"
                className="quick-reply-chip"
                disabled={disabled}
                onClick={() => setReply({ ...reply, text: template })}
              >
                {template.length > 44 ? template.slice(0, 44) + '…' : template}
              </button>
            ))}
          </div>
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
          <p className="muted text-xs">
            {lang === 'en'
              ? 'Sending a reply automatically notifies the learner in Notifications → Updates & Account.'
              : 'အကြောင်းပြန်ချက် ပို့လိုက်ပါက သင်ယူသူ၏ အသိပေးချက်များ → အပ်ဒိတ်နှင့် အကောင့် တက်ဘ်သို့ အလိုအလျောက် noti ပို့ပေးပါမည်။'}
          </p>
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
