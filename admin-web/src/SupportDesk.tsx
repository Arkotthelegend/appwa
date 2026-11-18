import { useEffect, useState } from 'react';
import {
  LifeBuoy,
  MessageSquare,
  Send,
  Clock,
  User,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ShieldCheck
} from 'lucide-react';
import { api, message } from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';
import { SupportAiDesk, SupportKnowledgeDesk, ticketStates, useSupportLabels, type TicketState } from './SupportKnowledgeDesk';

type Ticket = {
  id: string;
  userId: string;
  category: string;
  message: string;
  response: string | null;
  createdAt: string;
  access: string;
  reviewStatus: string | null;
  assignedToId: string | null;
  status: TicketState;
  version: number;
};
type Page = { items: Ticket[]; next: number | null };

function TicketControls({ row, agents, busy, save }: {
  row: Ticket; agents: { id: string }[]; busy: boolean; save: (status: TicketState, assignedToId: string | null) => void;
}) {
  const labels = useSupportLabels();
  const [assigned, setAssigned] = useState(row.assignedToId ?? '');
  const [status, setStatus] = useState(row.status);
  return <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
    event.preventDefault();
    save(status, assigned || null);
  }}>
    <label>{labels.ticketStatus} <select value={status} disabled={busy || Boolean(row.response)}
      onChange={(event) => setStatus(event.target.value as TicketState)}>
      {ticketStates.map((option) => <option key={option} value={option}>{labels.states[option]}</option>)}
    </select></label>
    <label className="min-w-0">{labels.assignee} <select value={assigned} disabled={busy} onChange={(event) => setAssigned(event.target.value)}>
      <option value="">{labels.unassigned}</option>
      {assigned && !agents.some((agent) => agent.id === assigned) && <option value={assigned}>{assigned}</option>}
      {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.id}</option>)}
    </select></label>
    <Button type="submit" size="sm" variant="outline"
      disabled={busy || (status === row.status && assigned === (row.assignedToId ?? ''))}>{labels.update}</Button>
  </form>;
}

export function SupportDesk() {
  const { t, formatDate } = useI18n();
  const labels = useSupportLabels();
  const [data, setData] = useState<Page>();
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [reply, setReply] = useState<{ id: string; requestId: string }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<TicketState | ''>('');
  const [agents, setAgents] = useState<{ id: string }[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    void api<Page>('/admin/support/tickets?offset=' + offset + (filter ? '&status=' + filter : ''), { signal: controller.signal })
      .then(setData)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setError(message(error));
      });
    return () => controller.abort();
  }, [offset, revision, filter]);

  useEffect(() => {
    const controller = new AbortController();
    void api<{ id: string }[]>('/admin/support/staff', { signal: controller.signal })
      .then(setAgents).catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(message(failure));
      });
    return () => controller.abort();
  }, []);

  async function updateTicket(row: Ticket, status: TicketState, assignedToId: string | null) {
    setBusy(true);
    setError('');
    try {
      await api('/admin/support/tickets/' + row.id, { method: 'PATCH', body: { status, assignedToId, version: row.version } });
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="register stack" aria-labelledby="support-title">
      <div className="section-head">
        <div className="flex items-center gap-2">
          <LifeBuoy className="w-5 h-5 text-blue-600" />
          <h2 id="support-title">{t('supportTitle')}</h2>
        </div>
      </div>

      <SupportKnowledgeDesk />
      <SupportAiDesk />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3>{labels.inbox}</h3>
        <label>{labels.ticketStatus} <select value={filter} onChange={(event) => {
          setOffset(0); setFilter(event.target.value as TicketState | '');
        }}>
          <option value="">{labels.all}</option>
          {ticketStates.map((status) => <option key={status} value={status}>{labels.states[status]}</option>)}
        </select></label>
      </div>

      {error && (
        <div className="banner flex items-center gap-2" role="alert">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data?.items.length === 0 && (
        <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="muted font-medium">{t('noTickets')}</p>
        </div>
      )}

      <div className="grid gap-3">
        {data?.items.map((row) => (
          <article
            key={row.id}
            className="p-4 bg-white rounded-xl border border-slate-200/90 shadow-2xs stack transition-all hover:border-slate-300"
          >
            <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  {row.category}
                </span>
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatDate(row.createdAt)}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 font-mono">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>{row.userId}</span>
              </div>
            </div>

            <div className="py-1">
              <p className="text-sm font-medium text-slate-900 leading-relaxed whitespace-pre-wrap">
                {row.message}
              </p>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 pt-1">
              <span className="flex items-center gap-1 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                {t('accessLevel')} - {row.access}
              </span>
              {row.reviewStatus && (
                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                  {row.reviewStatus}
                </span>
              )}
            </div>

            <TicketControls key={row.version} row={row} agents={agents} busy={busy}
              save={(status, assignedToId) => void updateTicket(row, status, assignedToId)} />

            {row.response ? (
              <div className="mt-2 p-3 rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-emerald-900 text-sm flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 block mb-0.5">
                    {t('responseLabel')}
                  </span>
                  <p className="whitespace-pre-wrap leading-relaxed">{row.response}</p>
                </div>
              </div>
            ) : row.status === 'RESOLVED' ? null : reply?.id === row.id ? (
              <form
                className="stack mt-2 p-3 bg-slate-50 rounded-lg border border-slate-200"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const fields = new FormData(event.currentTarget);
                  setBusy(true);
                  setError('');
                  try {
                    await api('/admin/support/tickets/' + row.id + '/reply', {
                      method: 'POST',
                      body: {
                        requestId: reply.requestId,
                        response: String(fields.get('response') ?? '').trim(),
                      },
                    });
                    setReply(undefined);
                    setRevision((key) => key + 1);
                  } catch (failure) {
                    setError(message(failure));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label>
                  <span>{t('replyInputLabel')}</span>
                  <textarea
                    name="response"
                    required
                    maxLength={1000}
                    placeholder={t('replyPlaceholder')}
                    rows={3}
                  />
                </label>
                <div className="flex items-center gap-2">
                  <Button type="submit" size="sm" disabled={busy} className="gap-1.5">
                    <Send className="w-3.5 h-3.5" />
                    <span>{t('sendReplyBtn')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setReply(undefined)}
                  >
                    {t('cancelBtn')}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-blue-600 hover:text-blue-700"
                  onClick={() => setReply({ id: row.id, requestId: crypto.randomUUID() })}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{t('replyBtn')}</span>
                </Button>
              </div>
            )}
          </article>
        ))}
      </div>

      <div className="actions pt-3 border-t border-slate-100">
        {offset > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setOffset(Math.max(0, offset - 20))}
            className="gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{t('prevPageBtn')}</span>
          </Button>
        )}
        {data?.next != null && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setOffset(data.next!)}
            className="gap-1"
          >
            <span>{t('nextPageBtn')}</span>
            <ChevronRight className="w-4 h-4" />
          </Button>
        )}
      </div>
    </section>
  );
}
