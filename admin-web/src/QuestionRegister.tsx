import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Filter,
  RotateCcw,
  Plus,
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

const queues = ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED'] as const;
const filterKeys = ['q', 'status', 'subjectId', 'topicId', 'type', 'difficulty', 'tag', 'readiness', 'schoolGrade', 'combination', 'bank'] as const;
const batchLimit = 20;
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
  githubImportLabel,
  onGitHubImport,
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
  onNew: () => void;
  githubImportLabel: string;
  onGitHubImport: () => void;
  onOpen: (id: string) => void;
  onBatch: () => void;
}) {
  const { t, statusText, typeText, difficultyText, lang, localize } = useI18n();
  const filters = pickSearch(search, filterKeys);
  const [draftFilters, setDraftFilters] = useState(filters);
  const moreFilters = useRef<HTMLDetailsElement>(null);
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
    setDraftFilters(filters);
    if (moreFilters.current && (filters.subjectId || filters.topicId || filters.type || filters.difficulty || filters.tag || filters.schoolGrade || filters.combination || filters.bank)) {
      moreFilters.current.open = true;
    }
  }, [filterPath]);

  function filter(event: FormEvent) {
    event.preventDefault();
    setNotice('');
    updateSearch(Object.fromEntries(filterKeys.map(key => [key, draftFilters[key]?.trim()])));
  }

  function edit(key: string, value: string) {
    setDraftFilters((previous) => ({ ...previous, [key]: value, ...(key === 'subjectId' && { topicId: '' }) }));
  }

  function openQueue(status: Status | '') {
    const selectQueue = (previous: Record<string, string>) => ({
      ...previous, status, ...(status !== 'DRAFT' && { readiness: '' }),
    });
    setNotice('');
    setDraftFilters(selectQueue);
    updateSearch(selectQueue(filters));
  }

  function clearFilters() {
    setDraftFilters({});
    updateSearch(Object.fromEntries(filterKeys.map(key => [key, undefined])));
    setNotice('');
  }

  const advancedCount = ['subjectId', 'topicId', 'type', 'difficulty', 'tag', 'schoolGrade', 'combination', 'bank'].filter(key => filters[key]).length;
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

  const subjectTopics = catalog.find(({ id }) => id === draftFilters.subjectId)?.topics ?? [];
  const readinessLabels = { ready: t('readyDrafts'), needs_explanation: t('missingExplanation'), assigned: t('assignedDrafts') };
  const action = filters.status === 'IN_REVIEW' ? 'approve' : filters.status === 'APPROVED' ? 'publish' : 'submit';
  const batch = batchActions[action];
  const BatchIcon = batch.icon;
  const canApprovePublish = action === 'approve' && superadmin && can('question.review') && can('question.publish');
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
          <Button size="sm" variant="outline" id="register-github-import" disabled={locked || batching}
            onClick={onGitHubImport}>{githubImportLabel}</Button>
          <Button size="sm" disabled={locked || batching || !Object.keys(topics).length}
            id="register-new-question" onClick={onNew}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            {t('newQuestionBtn')}
          </Button>
        </div>}
      </div>
      <form onSubmit={filter} className="stack question-filters" autoComplete="off">
        <fieldset className="filter-grid" disabled={locked || busy}>
          <label>
            <span>{t('searchLabel')}</span>
            <div className="relative">
              <input
                type="search"
                name="q"
                maxLength={120}
                placeholder={t('searchPlaceholder')}
                value={draftFilters.q ?? ''}
                onChange={(event) => edit('q', event.target.value)}
              />
            </div>
          </label>

          {filters.status === 'DRAFT' && <label><span>{t('draftReadiness')}</span>
            <select value={draftFilters.readiness ?? ''} onChange={(event) => edit('readiness', event.target.value)}>
              <option value="">{t('allOption')}</option>
              {Object.entries(readinessLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>}
        </fieldset>

        <details className="question-more-filters" ref={moreFilters}>
          <summary>{t('moreQuestionFilters')}{advancedCount > 0 && <span className="filter-count"> ({advancedCount})</span>}</summary>
          <fieldset className="filter-grid" disabled={locked || busy}>
            <label><span>{t('subjectLabel')}</span>
              <select value={draftFilters.subjectId ?? ''} onChange={(event) => edit('subjectId', event.target.value)}>
                <option value="">{t('allOption')}</option>
                {catalog.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            {subjectTopics.length > 0 && <label><span>{t('filterTopic')}</span>
              <select value={draftFilters.topicId ?? ''} onChange={(event) => edit('topicId', event.target.value)}>
                <option value="">{t('allOption')}</option>
                {subjectTopics.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>}
            <label>
              <span>{t('typeLabel')}</span>
              <select value={draftFilters.type ?? ''} onChange={(event) => edit('type', event.target.value)}>
                <option value="">{t('allOption')}</option>
                {Object.entries(typeText).map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('difficultyLabel')}</span>
              <select value={draftFilters.difficulty ?? ''} onChange={(event) => edit('difficulty', event.target.value)}>
                <option value="">{t('allOption')}</option>
                {Object.entries(difficultyText).map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>{t('tagLabel')}</span>
              <input
                maxLength={45}
                name="tag"
                placeholder={t('tagPlaceholder')}
                value={draftFilters.tag ?? ''}
                onChange={(event) => edit('tag', event.target.value)}
              />
            </label>
            <label>
              <span>{localize('အတန်း')}</span>
              <select value={draftFilters.schoolGrade ?? ''} onChange={(event) => edit('schoolGrade', event.target.value)}>
                <option value="">{t('allOption')}</option>
                <option value="G10">Grade 10</option>
                <option value="G11">Grade 11</option>
                <option value="G12">Grade 12</option>
              </select>
            </label>
            <label>
              <span>{localize('ဘာသာတွဲ')}</span>
              <select value={draftFilters.combination ?? ''} onChange={(event) => edit('combination', event.target.value)}>
                <option value="">{t('allOption')}</option>
                <option value="BIO">BIO</option>
                <option value="ECO">ECO</option>
              </select>
            </label>
            {can('competition.manage') && <label>
              <span>{localize('မေးခွန်းဘဏ်')}</span>
              <select value={draftFilters.bank ?? ''} onChange={(event) => edit('bank', event.target.value)}>
                <option value="">{t('allOption')}</option>
                <option value="PUBLIC">{localize('ပုံမှန် လေ့ကျင့်မှု')}</option>
                <option value="RANKED">{localize('အဆင့်သတ်မှတ် ပြိုင်ပွဲ')}</option>
              </select>
            </label>}
          </fieldset>
        </details>

        <div className="actions question-filter-tools">
          <Button type="submit" size="sm" variant="outline" disabled={locked || busy} className="gap-1.5">
            <Filter className="w-3.5 h-3.5" />
            <span>{t('filterBtn')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={locked || busy || (!hasFilters && !Object.values(draftFilters).some(Boolean))}
            className="gap-1.5 text-slate-500"
            onClick={clearFilters}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('clearFilterBtn')}</span>
          </Button>
        </div>
      </form>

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
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600">
                      {typeText[item.type] || item.type}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-600">
                      {difficultyText[item.difficulty] || item.difficulty}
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
