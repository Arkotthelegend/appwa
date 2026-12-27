import { useEffect, useRef, useState } from 'react';
import { api, message, query } from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

const copy = {
  en: {
    title: 'Knowledge base', search: 'Search questions, answers, or keywords', all: 'All statuses', newFaq: 'New FAQ',
    question: 'Question', keywords: 'Keywords (comma separated)', priority: 'Display priority', saved: 'FAQ saved.',
    empty: 'No matching FAQs.', save: 'Save draft', editor: 'Edit FAQ',
    allLanguages: 'All languages', keywordHint: 'Add phrases learners actually use, including Burmese and English variants.',
    ai: 'AI assistance and usage', load: 'Load statistics', on: 'Disable AI assistance', off: 'Enable AI assistance',
    configured: 'Provider configured', unavailable: 'Provider unavailable', cooldown: 'Retry after',
    attempts: 'Provider attempts today', messages: 'Chat responses today', none: 'No activity today.',
    faqStatus: 'Publication status', ticketStatus: 'Ticket status', assignee: 'Assigned to', unassigned: 'Unassigned', update: 'Save ticket changes', inbox: 'Ticket inbox',
    aiSettings: 'AI settings', workspace: 'Support views', mine: 'Assigned to me', assigned: 'Assigned', allAssignments: 'All assignments',
    results: 'Tickets shown', ticketDetails: 'Ticket details', backToInbox: 'Back to inbox', learnerId: 'Learner ID',
    reviewStatus: 'Payment review', previous: 'Previous page', next: 'Next page',
    categories: { ACCOUNT: 'Account', ACCESS: 'Access', REVIEW: 'Review', APP: 'App and offline practice' } as Record<string, string>,
  },
  my: {
    title: 'မေးလေ့ရှိသည့် မေးခွန်းများ', search: 'မေးခွန်း၊ အဖြေ သို့မဟုတ် အဓိကစကားလုံး ရှာရန်',
    all: 'အခြေအနေ အားလုံး', newFaq: 'အဖြေအသစ် ထည့်ရန်', question: 'မေးခွန်း',
    keywords: 'အဓိက စကားလုံးများ (ကော်မာဖြင့် ခွဲပါ)', priority: 'ပြသမှု ဦးစားပေးအဆင့်',
    saved: 'အဖြေ သိမ်းပြီးပါပြီ။', empty: 'ကိုက်ညီသော အဖြေ မရှိပါ။', save: 'မူကြမ်း သိမ်းရန်', editor: 'အဖြေ ပြင်ရန်',
    allLanguages: 'ဘာသာစကား အားလုံး', keywordHint: 'အသုံးပြုသူတွေ မေးလေ့ရှိတဲ့ မြန်မာ၊ အင်္ဂလိပ် စကားစုတွေ ထည့်ပါ။',
    ai: 'AI အသုံးပြုမှု စာရင်း', load: 'အသုံးပြုမှု ကြည့်ရန်', on: 'AI ပိတ်ရန်', off: 'AI ဖွင့်ရန်',
    configured: 'AI ဝန်ဆောင်မှု ချိတ်ဆက်ပြီး', unavailable: 'AI ဝန်ဆောင်မှု မရနိုင်ပါ', cooldown: 'ပြန်စမ်းနိုင်မည့်အချိန်',
    attempts: 'ယနေ့ AI တောင်းဆိုမှုများ', messages: 'ယနေ့ စကားပြော အဖြေများ', none: 'ယနေ့ အသုံးပြုမှု မရှိသေးပါ။',
    faqStatus: 'ထုတ်ပြန်မှု အခြေအနေ', ticketStatus: 'တောင်းဆိုမှု အခြေအနေ', assignee: 'တာဝန်ပေးထားသူ', unassigned: 'တာဝန် မပေးရသေးပါ',
    update: 'ပြောင်းလဲချက် သိမ်းရန်', inbox: 'အကူအညီ တောင်းဆိုမှုများ',
    aiSettings: 'AI ဆက်တင်များ', workspace: 'အကူအညီကဏ္ဍများ', mine: 'မိမိထံ တာဝန်ပေးထားမှု', assigned: 'တာဝန်ပေးထားပြီး',
    allAssignments: 'တာဝန်အားလုံး', results: 'ဖော်ပြထားသည့် တောင်းဆိုမှုများ', ticketDetails: 'တောင်းဆိုမှု အသေးစိတ်',
    backToInbox: 'တောင်းဆိုမှု စာရင်းသို့ ပြန်သွားရန်', learnerId: 'သင်ယူသူ ID', reviewStatus: 'ငွေပေးချေမှု စစ်ဆေးချက်',
    previous: 'ယခင်စာမျက်နှာ', next: 'နောက်စာမျက်နှာ',
    categories: { ACCOUNT: 'အကောင့်', ACCESS: 'အသုံးပြုခွင့်', REVIEW: 'စစ်ဆေးမှု', APP: 'အက်ပ်နှင့် အော့ဖ်လိုင်း လေ့ကျင့်မှု' } as Record<string, string>,
  },
} as const;
export const ticketStates = ['OPEN', 'IN_PROGRESS', 'RESOLVED'] as const;
export type TicketState = typeof ticketStates[number];
const statusCopy = {
  en: {
    DRAFT: 'Draft', IN_REVIEW: 'In review', APPROVED: 'Approved', PUBLISHED: 'Published', ARCHIVED: 'Archived',
    OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved',
  },
  my: {
    DRAFT: 'မူကြမ်း', IN_REVIEW: 'စစ်ဆေးနေသည်', APPROVED: 'အတည်ပြုပြီး', PUBLISHED: 'ထုတ်ပြန်ပြီး', ARCHIVED: 'သိမ်းဆည်းပြီး',
    OPEN: 'ဖွင့်ထားသည်', IN_PROGRESS: 'ဆောင်ရွက်နေသည်', RESOLVED: 'ဖြေရှင်းပြီး',
  },
} as const;
export function useSupportLabels() {
  const { lang } = useI18n();
  return { ...copy[lang], states: statusCopy[lang] };
}

const categories = ['ACCOUNT', 'ACCESS', 'REVIEW', 'APP'] as const;
const visibleFaqStatuses = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
const transitions = {
  DRAFT: ['IN_REVIEW', 'ARCHIVED'], IN_REVIEW: ['DRAFT', 'APPROVED', 'ARCHIVED'],
  APPROVED: ['DRAFT', 'PUBLISHED', 'ARCHIVED'], PUBLISHED: ['ARCHIVED'], ARCHIVED: ['DRAFT'],
} as const;
type FaqStatus = keyof typeof transitions;
type Fields = { category: string; language: string; question: string; answer: string; keywords: string; priority: number };
type Faq = Omit<Fields, 'keywords'> & { id: string; keywords: string[]; status: FaqStatus; version: number; updatedAt: string };
type Page = { items: Faq[]; next: number | null };
const blank: Fields = { category: 'APP', language: 'my', question: '', answer: '', keywords: '', priority: 0 };

export function SupportKnowledgeDesk({ onDirtyChange }: { onDirtyChange?: (dirty: boolean) => void } = {}) {
  const labels = useSupportLabels();
  const { t, formatDate, lang, localize } = useI18n();
  const [filter, setFilter] = useState({ term: '', status: '', language: '', offset: 0 });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState<Page>();
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<{ faq?: Faq; values: Fields; initial: Fields }>();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const editorHeadingRef = useRef<HTMLHeadingElement>(null);
  const dirty = Boolean(editor && JSON.stringify(editor.values) !== JSON.stringify(editor.initial));

  useEffect(() => {
    onDirtyChange?.(dirty);
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      onDirtyChange?.(false);
    };
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    const controller = new AbortController();
    void api<Page>(query('/admin/support/faqs', {
      q: filter.term, status: filter.status, language: filter.language, offset: String(filter.offset),
    }),
      { signal: controller.signal }).then(setPage).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(message(failure));
    });
    return () => controller.abort();
  }, [filter, revision]);

  function edit(faq: Faq) {
    const { category, language, question, answer, keywords, priority } = faq;
    const values = { category, language, question, answer, keywords: keywords.join(', '), priority };
    setEditor({ faq, values, initial: values });
    setFeedback('');
    setError('');
    requestAnimationFrame(() => editorHeadingRef.current?.focus());
  }

  async function save(status?: FaqStatus) {
    if (!editor) return;
    const { faq, values } = editor;
    const fields = { ...values, keywords: values.keywords.split(',').map((word) => word.trim()).filter(Boolean) };
    setPending(true);
    setError('');
    setFeedback('');
    try {
      const updated = await api<Faq>('/admin/support/faqs' + (faq ? '/' + faq.id : ''), {
        method: faq ? 'PATCH' : 'POST',
        body: status && faq ? { status, version: faq.version } : { ...fields, ...(faq && { version: faq.version }) },
      });
      edit(updated);
      setFeedback(labels.saved);
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPending(false);
    }
  }

  const editable = !editor?.faq || ['DRAFT', 'PUBLISHED'].includes(editor.faq.status);
  function change<K extends keyof Fields>(key: K, value: Fields[K]) {
    setEditor((current) => current && { ...current, values: { ...current.values, [key]: value } });
  }

  return (
    <section className="panel stack">
      <h2>{labels.title}</h2>
      <div className="stack mt-4">
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          setFilter({ ...filter, term: search.trim(), offset: 0 });
        }}>
          <label className="grow"><span>{labels.search}</span>
            <input value={search} maxLength={200} onChange={(event) => setSearch(event.target.value)} /></label>
          <label><span>{labels.faqStatus}</span>
            <select value={filter.status} onChange={(event) => setFilter({ ...filter, status: event.target.value, offset: 0 })}>
              <option value="">{labels.all}</option>
              {visibleFaqStatuses.map((status) => <option key={status} value={status}>{labels.states[status]}</option>)}
            </select>
          </label>
          <label><span>{t('supportFaqLanguage')}</span>
            <select value={filter.language} onChange={(event) => setFilter({ ...filter, language: event.target.value, offset: 0 })}>
              <option value="">{labels.allLanguages}</option>
              <option value="my">မြန်မာ</option>
              <option value="en">English</option>
            </select>
          </label>
          <Button type="submit">{lang === 'my' ? 'ရှာရန်' : 'Search'}</Button>
          <Button type="button" variant="outline" disabled={pending} onClick={() => {
            const values = { ...blank, language: lang };
            setEditor({ values, initial: values }); setFeedback(''); setError('');
            requestAnimationFrame(() => editorHeadingRef.current?.focus());
          }}>{labels.newFaq}</Button>
        </form>
        {error && <p role="alert" className="banner">{localize(error)}</p>}
        {feedback && <p role="status">{feedback}</p>}
        {editor && (
          <form className="stack rounded-lg border border-slate-200 bg-slate-50 p-4" onSubmit={(event) => { event.preventDefault(); void save(); }}>
            <h3 ref={editorHeadingRef} tabIndex={-1}>{editor.faq ? labels.editor : labels.newFaq}</h3>
            <fieldset disabled={pending || !editable} className="stack">
              <div className="grid gap-3 sm:grid-cols-3">
                <label>{t('supportFaqCategory')} <select value={editor.values.category} onChange={(event) => change('category', event.target.value)}>
                  {categories.map((category) => <option key={category}>{category}</option>)}
                </select></label>
                <label>{t('supportFaqLanguage')} <select value={editor.values.language} onChange={(event) => change('language', event.target.value)}>
                  <option value="my">မြန်မာ</option><option value="en">English</option>
                </select></label>
                <label>{labels.priority} <input required type="number" min={0} max={100} value={editor.values.priority}
                  onChange={(event) => change('priority', Number(event.target.value))} /></label>
              </div>
              <label>{labels.question} <input required maxLength={200} value={editor.values.question}
                onChange={(event) => change('question', event.target.value)} /></label>
              <label>{t('supportFaqAnswer')} <textarea required maxLength={1000} rows={4} value={editor.values.answer}
                onChange={(event) => change('answer', event.target.value)} /></label>
              <label>{labels.keywords} <input maxLength={600} value={editor.values.keywords}
                onChange={(event) => change('keywords', event.target.value)} /><small>{labels.keywordHint}</small></label>
            </fieldset>
            <p className="muted">{t('supportFaqHelp')}</p>
            <div className="actions">
              {editable && (
                <Button type="submit" disabled={pending}>
                  {editor.faq?.status === 'PUBLISHED' ? t('saveBtn') : labels.save}
                </Button>
              )}
              {editor.faq && editor.faq.status !== 'PUBLISHED' && editor.faq.status !== 'ARCHIVED' && (
                <Button type="button" disabled={pending} variant="outline" onClick={() => void save('PUBLISHED')}>
                  {labels.states.PUBLISHED}
                </Button>
              )}
              {editor.faq?.status === 'PUBLISHED' && (
                <Button type="button" disabled={pending} variant="outline" onClick={() => void save('DRAFT')}>
                  {lang === 'en' ? 'Unpublish' : 'မူကြမ်းသို့ ပြန်ထားရန်'}
                </Button>
              )}
              {editor.faq && editor.faq.status !== 'ARCHIVED' && (
                <Button type="button" disabled={pending} variant="outline" onClick={() => void save('ARCHIVED')}>
                  {labels.states.ARCHIVED}
                </Button>
              )}
              {editor.faq?.status === 'ARCHIVED' && (
                <Button type="button" disabled={pending} variant="outline" onClick={() => void save('DRAFT')}>
                  {lang === 'en' ? 'Restore draft' : 'မူကြမ်းအဖြစ် ပြန်ဖွင့်ရန်'}
                </Button>
              )}
              <Button type="button" disabled={pending} variant="ghost" onClick={() => setEditor(undefined)}>{t('cancelBtn')}</Button>
            </div>
          </form>
        )}
        {page?.items.length === 0 && <p className="muted">{labels.empty}</p>}
        <ul className="divide-y divide-line rounded-lg border border-slate-200">
          {page?.items.map((faq) => <li key={faq.id} className="flex min-w-0 flex-wrap items-center gap-3 p-3">
            <div className="grow min-w-0">
              <strong className="break-words">{faq.question}</strong>
              <div className="muted text-sm">{labels.states[faq.status]} · {faq.language === 'my' ? 'မြန်မာ' : 'English'} · {formatDate(faq.updatedAt)}</div>
            </div>
            <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => edit(faq)}>{labels.editor}</Button>
          </li>)}
        </ul>
        <div className="actions">
          {filter.offset > 0 && <Button size="sm" variant="outline" onClick={() => setFilter({ ...filter, offset: filter.offset - 20 })}>{t('prevPageBtn')}</Button>}
          {page?.next != null && <Button size="sm" variant="outline" onClick={() => setFilter({ ...filter, offset: page.next! })}>{t('nextPageBtn')}</Button>}
        </div>
      </div>
    </section>
  );
}

type Report = {
  enabled: boolean; configured: boolean; model: string; provider: string; cooldownUntil: string | null;
  dailyLimit: number; attempts: Record<string, number>; messages: Record<string, number>;
};
export function SupportAiDesk() {
  const labels = useSupportLabels();
  const { formatDate, lang, localize } = useI18n();
  const [report, setReport] = useState<Report>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function refresh(enabled?: boolean) {
    setPending(true);
    setError('');
    try {
      if (enabled !== undefined) await api('/admin/support/ai-settings', { method: 'PATCH', body: { enabled } });
      setReport(await api<Report>('/admin/support/ai-usage'));
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPending(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  return (
    <section className="panel stack">
      <h2>{labels.ai}</h2>
      <div className="stack mt-4">
        <div className="actions">
          <Button type="button" variant="outline" disabled={pending} onClick={() => void refresh()}>
            {lang === 'en' ? 'Refresh' : 'ပြန်စစ်ရန်'}
          </Button>
          {report && <Button type="button" disabled={pending} onClick={() => void refresh(!report.enabled)}>
            {report.enabled ? labels.on : labels.off}
          </Button>}
        </div>
        {error && <p role="alert" className="banner">{localize(error)}</p>}
        {!report && pending && <p role="status" className="muted">{lang === 'en' ? 'Loading AI settings…' : 'AI ဆက်တင်များ ရယူနေသည်…'}</p>}
        {report && <>
          <p>{report.configured ? labels.configured : labels.unavailable} · {report.provider} · {report.model}</p>
          {report.cooldownUntil && Date.parse(report.cooldownUntil) > Date.now() && <p>{labels.cooldown} {formatDate(report.cooldownUntil)}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            {([[labels.attempts + ' / ' + report.dailyLimit, report.attempts], [labels.messages, report.messages]] as const).map(([title, entries]) => (
              <section key={title} className="rounded-lg border p-3">
                <h3>{title}</h3>
                {!Object.keys(entries).length && <p className="muted">{labels.none}</p>}
                <dl>{Object.entries(entries).map(([key, count]) => <div key={key} className="flex justify-between gap-3">
                  <dt>{key}</dt><dd>{count}</dd>
                </div>)}</dl>
              </section>
            ))}
          </div>
        </>}
      </div>
    </section>
  );
}
