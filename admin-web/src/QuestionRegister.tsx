import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Search,
  RotateCcw,
  Plus,
  Layers,
  Send,
  Check,
  Upload,
  ChevronDown,
  HelpCircle,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import {
  api,
  ApiError,
  message,
  query,
  type QuestionList,
  type Status,
  type Subject
} from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';
import { pickSearch, type QueueLocation } from './adminLocation';
import { QuestionHierarchyBrowser } from './QuestionHierarchyBrowser';
import type { NewQuestionDefaults } from './QuestionEditor';
import { bulkQuestionLabels } from './bulkQuestionLabels';
import { effectiveQuestionType, extractSubsection, isEnglishSubject, type EffectiveQuestionType } from './questionFormat';

const queues = ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED'] as const;
const filterKeys = ['q', 'status', 'curriculumSubject', 'schoolGrade', 'subjectId', 'topicId', 'type', 'subsection', 'readiness', 'bank'] as const;
const batchLimit = 200;
const batchActions = {
  submit: { label: 'batchSubmitBtn', complete: 'batchSubmittedNotice', confirm: null, icon: Send },
  approve: { label: 'batchAllowBtn', complete: 'batchAllowedNotice', confirm: 'batchAllowConfirm', icon: Check },
  'approve-publish': { label: 'batchApprovePublishBtn', complete: 'batchPublishedNotice', confirm: 'batchApprovePublishConfirm', icon: Upload },
  publish: { label: 'batchPublishBtn', complete: 'batchPublishedNotice', confirm: 'batchPublishConfirm', icon: Upload },
} as const;

export function QuestionRegister({
  catalog,
  can,
  userId,
  superadmin,
  locked,
  selectedId,
  revisionKey,
  search,
  updateSearch,
  onNew,
  onBulkNew,
  onOpen,
  onBatch,
}: QueueLocation & {
  catalog: Subject[];
  can: (permission: string) => boolean;
  userId: string;
  superadmin: boolean;
  locked: boolean;
  selectedId?: string;
  revisionKey: number;
  onNew: (defaults?: NewQuestionDefaults) => void;
  onBulkNew?: (defaults?: NewQuestionDefaults) => void;
  onOpen: (id: string) => void;
  onBatch: () => void;
}) {
  const { t, statusText, effectiveTypeLabel, lang, localize } = useI18n();
  const filters = pickSearch(search, filterKeys);
  const [searchDraft, setSearchDraft] = useState(filters.q ?? '');
  const [list, setList] = useState<QuestionList>({ items: [], next: null });
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [batching, setBatching] = useState(false);
  const busy = loading || batching;
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [notice, setNotice] = useState('');
  const noticeTarget = useRef<HTMLDivElement>(null);
  const queueRequest = useRef<AbortController | null>(null);
  const filterPath = query('/admin/questions', filters);
  const topics = Object.fromEntries(catalog.flatMap((subject) => subject.topics.map((topic) => [topic.id, topic.name])));
  const topicIsEnglish = Object.fromEntries(
    catalog.flatMap((subject) => subject.topics.map((topic) => [topic.id, isEnglishSubject(subject)])),
  );

  useEffect(() => {
    if (notice && (document.activeElement === document.body || document.activeElement?.closest('.question-bulk-actions'))) {
      noticeTarget.current?.focus();
    }
  }, [notice]);

  useEffect(() => {
    const request = new AbortController();
    queueRequest.current = request;
    setLoading(true);
    setError('');
    setSelected([]);
    setLoadFailed(false);
    setNeedsRefresh(false);
    setList({ items: [], next: null });
    api<QuestionList>(filterPath, { signal: request.signal })
      .then((result) => { if (!request.signal.aborted) setList(result); })
      .catch((failure) => {
        if (!request.signal.aborted) { setLoadFailed(true); setError(message(failure)); }
      })
      .finally(() => {
        if (!request.signal.aborted) setLoading(false);
      });
    return () => request.abort();
  }, [filterPath, revisionKey, retry]);

  useEffect(() => {
    setSearchDraft(filters.q ?? '');
  }, [filters.q]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setNotice('');
    updateSearch({ q: searchDraft.trim() || undefined });
  }

  function applyHierarchy(patch: Record<string, string | undefined>) {
    setNotice('');
    updateSearch(patch);
  }

  function openQueue(status: Status | '') {
    setNotice('');
    updateSearch({ status: status || undefined, ...(status !== 'DRAFT' && { readiness: undefined }) });
  }

  function clearFilters() {
    setSearchDraft('');
    updateSearch(Object.fromEntries(filterKeys.map(key => [key, undefined])));
    setNotice('');
  }

  const hasFilters = Object.values(filters).some(Boolean);

  async function more() {
    if (!list.next || busy) return;
    const signal = queueRequest.current?.signal;
    if (!signal || signal.aborted) return;
    setError('');
    setLoading(true);
    try {
      const result = await api<QuestionList>(query('/admin/questions', { ...filters, after: list.next }), { signal });
      if (!signal.aborted) setList({ items: [...list.items, ...result.items], next: result.next });
    } catch (failure) {
      if (!signal.aborted) setError(message(failure));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  async function runBatch(operation: keyof typeof batchActions) {
    const items = list.items
      .filter((item) => selected.includes(item.questionId) && eligibleIds.has(item.questionId))
      .map(({ questionId, version }) => ({ questionId, version }));
    if (!items.length || busy || locked || needsRefresh) return;
    const count = number.format(items.length);
    const batch = batchActions[operation];
    if (batch.confirm && !window.confirm(t(batch.confirm, { count }))) return;
    setBatching(true);
    setError('');
    setNotice('');
    try {
      await api('/admin/questions/batch-' + operation, { method: 'POST', body: { items } });
      setNotice(t(batch.complete, { count }));
      onBatch();
    } catch (failure) {
      setNeedsRefresh(failure instanceof ApiError && (failure.status === 404 || failure.status === 409));
      setError(message(failure));
    } finally {
      setBatching(false);
    }
  }

  const readinessLabels = { ready: t('readyDrafts'), needs_explanation: t('missingExplanation'), assigned: t('assignedDrafts') };
  const action = filters.status === 'IN_REVIEW' ? 'approve' : filters.status === 'APPROVED' ? 'publish' : 'submit';
  const batch = batchActions[action];
  const BatchIcon = batch.icon;
  const canApprovePublish =
    action === 'approve' && ((can('question.review') && can('question.publish')) || can('question.publish_own'));
  const number = new Intl.NumberFormat(lang === 'my' ? 'my-MM' : 'en-US');
  const eligibleIds = new Set(list.items.filter((item) => action === 'submit'
    ? item.status === 'DRAFT' && !item.submissionBlocker &&
      (can('question.edit_any') || (item.creatorId === userId && can('question.edit_own')))
    : item.reviewAction === action).map(({ questionId }) => questionId));
  const selectableCount = Math.min(batchLimit, eligibleIds.size);
  const selectionFull = selected.length >= selectableCount;
  const selectEligible = () => setSelected((current) => [...new Set([...current, ...eligibleIds])].slice(0, batchLimit));

  return (
    <section className="register stack" aria-labelledby="register-title">
      <h2 id="register-title" className="sr-only" tabIndex={-1}>{t('questionRegisterTitle')}</h2>
      <div className="question-register-header">
        <label className="question-queue-select">
          {t('questionQueues')}
          <select value={filters.status ?? ''} disabled={locked || busy} onChange={event => openQueue(event.target.value as Status | '')}>
            {(['', ...queues] as const).map(status => <option key={status} value={status}>
              {status ? statusText[status] : t('allOption')}
            </option>)}
          </select>
        </label>
        <div className="question-queues" role="group" aria-label={t('questionQueues')}>
          {(['', ...queues] as const).map((status) => (
            <Button key={status} size="sm" variant="ghost" aria-pressed={(filters.status ?? '') === status}
              disabled={locked || busy} onClick={() => openQueue(status)}>
              {status ? statusText[status] : t('allOption')}
            </Button>
          ))}
        </div>
        {can('question.create') && <div className="actions">
          {onBulkNew && (
            <Button
              size="sm"
              variant="outline"
              disabled={locked || batching || !Object.keys(topics).length}
              id="register-bulk-add"
              onClick={() => onBulkNew({
                topicId: filters.topicId || undefined,
                effectiveType: (filters.type as EffectiveQuestionType | undefined) || undefined,
                subsection: filters.subsection || undefined,
              })}
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
              {bulkQuestionLabels[lang].openButton}
            </Button>
          )}
          <Button size="sm" disabled={locked || batching || !Object.keys(topics).length}
            id="register-new-question" onClick={() => onNew({
              topicId: filters.topicId || undefined,
              effectiveType: (filters.type as EffectiveQuestionType | undefined) || undefined,
              subsection: filters.subsection || undefined,
            })}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            {t('newQuestionBtn')}
          </Button>
        </div>}
      </div>
      <div className="stack question-filters">
        <form onSubmit={submitSearch} className="question-search-bar" autoComplete="off">
          <fieldset className="question-search-fields" disabled={locked || busy}>
            <label className="flex-1 min-w-[14rem]">
              <span className="sr-only">{t('searchLabel')}</span>
              <input
                type="search"
                name="q"
                maxLength={120}
                placeholder={t('searchPlaceholder')}
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
              />
            </label>

            {filters.status === 'DRAFT' && (
              <label className="min-w-[11rem]">
                <span className="sr-only">{t('draftReadiness')}</span>
                <select
                  aria-label={t('draftReadiness')}
                  value={filters.readiness ?? ''}
                  onChange={(event) => applyHierarchy({ readiness: event.target.value || undefined })}
                >
                  <option value="">{t('draftReadiness')}: {t('allOption')}</option>
                  {Object.entries(readinessLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            )}

            <div className="actions">
              <Button type="submit" size="sm" variant="outline" disabled={locked || busy} className="gap-1.5">
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('searchAccountsButton')}</span>
              </Button>
              {(hasFilters || searchDraft.trim()) && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={locked || busy}
                  className="gap-1.5 text-slate-500"
                  onClick={clearFilters}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('clearFilterBtn')}</span>
                </Button>
              )}
            </div>
          </fieldset>
        </form>

        <QuestionHierarchyBrowser
          catalog={catalog}
          filters={filters}
          disabled={locked || busy}
          onChange={applyHierarchy}
        />
      </div>

      {notice && (
        <div className="notice flex items-center gap-2" ref={noticeTarget} tabIndex={-1} role="status">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{localize(notice)}</span>
        </div>
      )}

      {error && (
        <div className="banner flex items-center gap-2" role="alert">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{localize(error)}</span>
          {(loadFailed || needsRefresh) && <Button variant="outline" size="sm" disabled={busy}
            onClick={() => setRetry(value => value + 1)}>{t(needsRefresh ? 'refreshQuestions' : 'retry')}</Button>}
        </div>
      )}

      {selectableCount > 0 && (
        <div className="question-bulk-actions">
          <span role="status" className="question-selection-count">{
            t('selectedCount', { count: number.format(selected.length), limit: number.format(batchLimit) })}</span>
          <Button variant="outline" size="sm" disabled={locked || busy || (needsRefresh && !selectionFull)}
            onClick={selectionFull ? () => setSelected([]) : selectEligible}>
            {selectionFull ? t('clearSelection') : t('selectEligible', { count: number.format(selectableCount) })}
          </Button>
          {selected.length > 0 && !selectionFull && <Button variant="ghost" size="sm" disabled={locked || busy}
            onClick={() => setSelected([])}>{t('clearSelection')}</Button>}
          {selected.length > 0 && <Button
            variant={canApprovePublish ? 'outline' : 'default'}
            size="sm"
            disabled={busy || locked || needsRefresh}
            onClick={() => void runBatch(action)}
            className="gap-1.5"
          >
            <BatchIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t(batching ? 'batchWorking' : batch.label)}</span>
          </Button>}
          {selected.length > 0 && canApprovePublish && <Button size="sm" disabled={busy || locked || needsRefresh}
            onClick={() => void runBatch('approve-publish')} className="gap-1.5">
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('batchApprovePublishBtn')}</span>
          </Button>}
        </div>
      )}

      {/* Question List */}
      {busy && list.items.length === 0 ? (
        <div className="grid gap-2" role="status" aria-label={t('loading')}>
          <div className="h-16 rounded-lg skeleton" />
          <div className="h-16 rounded-lg skeleton" />
          <div className="h-16 rounded-lg skeleton" />
        </div>
      ) : !busy && !loadFailed && !list.items.length ? (
        <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          <HelpCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="muted font-medium">{t('noQuestionsFound')}</p>
          {hasFilters && <Button variant="outline" size="sm" className="mt-3" onClick={clearFilters}>{t('clearFilterBtn')}</Button>}
        </div>
      ) : (
        <ul className={selectableCount ? 'question-list is-batchable' : 'question-list'}>
          {list.items.map((item) => {
            const batchable = eligibleIds.has(item.questionId);
            const effType = effectiveQuestionType(item.type, item.tags);
            const sub = extractSubsection(item.tags);

            return (
              <li key={item.questionId} className="register-row group">
                {batchable && (
                  <label className="question-select-target"><input
                    type="checkbox"
                    aria-label={t('selectQuestion', { prompt: item.prompt })}
                    checked={selected.includes(item.questionId)}
                    disabled={locked || busy || needsRefresh || (selected.length >= batchLimit && !selected.includes(item.questionId))}
                    onChange={(event) =>
                      setSelected((ids) =>
                        event.target.checked
                          ? [...ids, item.questionId]
                          : ids.filter((id) => id !== item.questionId)
                      )
                    }
                  /></label>
                )}
                <button
                  type="button"
                  id={'register-question-' + item.questionId}
                  className="question-row"
                  disabled={locked || busy}
                  aria-current={selectedId === item.questionId ? 'true' : undefined}
                  onClick={() => onOpen(item.questionId)}
                >
                  <span className="row-prompt group-hover:text-blue-600 transition-colors">
                    {item.prompt}
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
                      {topics[item.topicId] || item.topicId}
                    </span>
                    {sub && (
                      <span className="subsection-badge">
                        {sub}
                      </span>
                    )}
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${effType === 'FILL_BLANK' ? 'type-badge-fill-blank' : 'bg-slate-100 text-slate-600'}`}>
                      {effectiveTypeLabel(effType, topicIsEnglish[item.topicId])}
                    </span>
                    {!filters.status && <span className={'status ' + item.status}>
                      {statusText[item.status] || item.status}
                    </span>}
                    {item.status === 'DRAFT' && item.submissionBlocker !== undefined &&
                      <span className={item.submissionBlocker ? 'draft-blocker' : 'draft-ready'}>
                        {readinessLabels[item.submissionBlocker ?? 'ready']}
                      </span>}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {list.next && (
        <Button
          variant="outline"
          size="sm"
          disabled={locked || busy}
          onClick={() => void more()}
          className="w-full gap-1.5 mt-2"
        >
          <ChevronDown className="w-4 h-4" />
          <span>{t('loadMoreBtn')}</span>
        </Button>
      )}
    </section>
  );
}
