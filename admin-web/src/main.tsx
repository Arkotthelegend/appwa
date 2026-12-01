import '@fontsource/noto-sans-myanmar/400.css';
import '@fontsource/noto-sans-myanmar/600.css';
import '@fontsource/noto-sans-myanmar/700.css';
import './styles.css';
import { lazy, StrictMode, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from '@firebase/auth';
import {
  LayoutDashboard,
  HelpCircle,
  FolderTree,
  FileText,
  AlertTriangle,
  Trophy,
  CreditCard,
  LifeBuoy,
  Users,
  ShieldCheck,
  LogOut,
  ChevronRight,
  Menu,
  X,
  Plus,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { api, auth, message, type Dashboard, type Revision, type Subject } from './api';
import type { SearchChanges } from './adminLocation';
import { Button } from './components/ui/button';
import { AdminOverview } from './AdminOverview';
import { Catalog } from './Catalog';
import { SupportDesk } from './SupportDesk';
import { QuestionRegister } from './QuestionRegister';
import { githubImportLabels } from './githubImportLabels';
import { AuditLog, ExplanationDesk, People, ReportInbox } from './WorkflowPanels';
import { I18nProvider, LanguageToggle, useI18n, type Translations } from './i18n';

const CompetitionDesk = lazy(() => import('./CompetitionDesk').then(({ CompetitionDesk }) => ({ default: CompetitionDesk })));
const PaymentDesk = lazy(() => import('./PaymentDesk').then(({ PaymentDesk }) => ({ default: PaymentDesk })));
const QuestionEditor = lazy(() => import('./QuestionEditor').then(({ QuestionEditor }) => ({ default: QuestionEditor })));
const GitHubQuestionImport = lazy(() => import('./GitHubQuestionImport').then(({ GitHubQuestionImport }) => ({ default: GitHubQuestionImport })));

function Brand() {
  const { t } = useI18n();
  return (
    <div className="brand">
      <div className="brand-icon-wrapper">
        <img src="/reed-logo.png" alt="" width="30" height="30" />
      </div>
      <div className="flex items-center gap-2">
        <span className="font-bold text-slate-900 tracking-tight text-lg">{t('brandName')}</span>
        <span className="brand-badge">{t('adminBadge')}</span>
      </div>
    </div>
  );
}

function Login() {
  const { t } = useI18n();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await signInWithEmailAndPassword(auth, String(fields.get('email')).trim(), String(fields.get('password')));
    } catch {
      setError(t('loginError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <div className="login-intro">
        <div className="flex items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-2.5">
            <div className="brand-icon-wrapper">
              <img src="/reed-logo.png" alt="" width="30" height="30" />
            </div>
            <span className="font-bold text-white text-xl tracking-tight">{t('brandName')}</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30 font-semibold tracking-wider">
              {t('adminBadge')}
            </span>
          </div>
          <LanguageToggle />
        </div>

        <h1 className="text-3xl font-extrabold text-white tracking-tight">{t('loginTitle')}</h1>
        <p className="mt-3 text-slate-300 text-sm leading-relaxed max-w-md">
          {t('loginSubtitle')}
        </p>

        <div className="mt-10 pt-8 border-t border-slate-800 flex items-center gap-3 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-blue-400" />
          <span>{t('loginSecurity')}</span>
        </div>
      </div>

      <div className="login-form">
        <div className="mb-2">
          <h2>{t('loginHeading')}</h2>
          <p className="text-sm text-slate-500 mt-1">{t('loginSubheading')}</p>
        </div>

        {auth ? (
          <form className="stack" onSubmit={signIn}>
            <label>
              <span>{t('emailLabel')}</span>
              <input
                required
                name="email"
                type="email"
                autoComplete="username"
                maxLength={254}
                placeholder={t('emailPlaceholder')}
              />
            </label>
            <label>
              <span>{t('passwordLabel')}</span>
              <input
                required
                name="password"
                type="password"
                autoComplete="current-password"
                maxLength={256}
                placeholder={t('passwordPlaceholder')}
              />
            </label>
            <Button type="submit" disabled={busy} className="w-full mt-2">
              {busy ? t('signingInBtn') : t('signInBtn')}
            </Button>
            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}
          </form>
        ) : (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm" role="status">
            <p className="font-medium">{t('notConfigured')}</p>
          </div>
        )}
      </div>
    </main>
  );
}

type Section = 'dashboard' | 'questions' | 'catalog' | 'explanations' | 'reports' | 'people' | 'audit' | 'competitions' | 'payments' | 'support';

const sectionIcons: Record<Section, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  questions: HelpCircle,
  catalog: FolderTree,
  explanations: FileText,
  reports: AlertTriangle,
  competitions: Trophy,
  payments: CreditCard,
  support: LifeBuoy,
  people: Users,
  audit: ShieldCheck,
};

const sectionKeyMap: Record<Section, keyof Translations> = {
  dashboard: 'navDashboard',
  questions: 'navQuestions',
  catalog: 'navCatalog',
  explanations: 'navExplanations',
  reports: 'navReports',
  competitions: 'navCompetitions',
  payments: 'navPayments',
  support: 'navSupport',
  people: 'navPeople',
  audit: 'navAudit',
};

function Workspace({ email }: { email: string | null }) {
  const { t, lang, statusText } = useI18n();
  const [account, setAccount] = useState<{ id: string; permissions: string[] }>();
  const [dashboard, setDashboard] = useState<Dashboard>();
  const [catalog, setCatalog] = useState<Subject[]>([]);
  const [location, setLocation] = useState(window.location.search);
  const acceptedLocation = useRef(location);
  const search = new URLSearchParams(location);
  const page = search.get('desk') ?? 'dashboard';
  const [navOpen, setNavOpen] = useState(false);
  const [loadedEditor, setEditor] = useState<Revision>();
  const dirtyEditor = useRef(false);
  const onDirtyChange = useCallback((dirty: boolean) => { dirtyEditor.current = dirty; }, []);
  const [revisionKey, setRevisionKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ text: string; warning: boolean }>();
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const registerOrigin = useRef('register-title');
  const heading = useRef<HTMLHeadingElement>(null);
  const can = (permission: string) => account?.permissions.includes(permission) ?? false;

  function writeLocation(params: URLSearchParams, replace = false) {
    const next = params.size ? '?' + params.toString() : '';
    if (next === acceptedLocation.current) return;
    window.history[replace ? 'replaceState' : 'pushState'](null, '', window.location.pathname + next);
    acceptedLocation.current = next;
    setLocation(next);
  }

  function updateSearch(changes: SearchChanges, replace = false) {
    const params = new URLSearchParams(acceptedLocation.current);
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    writeLocation(params, replace);
  }

  useEffect(() => {
    const restore = () => {
      const next = window.location.search;
      if (next === acceptedLocation.current) return;
      if (dirtyEditor.current && !window.confirm(t('unsavedWarning'))) {
        window.history.pushState(null, '', window.location.pathname + acceptedLocation.current);
        return;
      }
      acceptedLocation.current = next;
      setLocation(next);
      setNotice(undefined);
      setNavOpen(false);
    };
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [t]);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const current = await api<{ id: string; permissions: string[] }>('/me', { signal });
    if (signal?.aborted) return;
    setAccount(current);
    if (!current.permissions.includes('admin:read')) return;
    const [summary, subjects] = await Promise.all([
      api<Dashboard>('/admin/dashboard', { signal }),
      api<Subject[]>('/admin/catalog', { signal }),
    ]);
    if (signal?.aborted) return;
    setDashboard(summary);
    setCatalog(subjects);
  }, []);

  useEffect(() => {
    const request = new AbortController();
    const load = () => void refresh(request.signal).catch((failure) => {
      if (!request.signal.aborted) setError(message(failure));
    }).finally(() => { if (!request.signal.aborted) setLoading(false); });
    load();
    window.addEventListener('focus', load);
    return () => { request.abort(); window.removeEventListener('focus', load); };
  }, [refresh]);

  function open(id: string) {
    registerOrigin.current = 'register-question-' + id;
    setError('');
    setNotice(undefined);
    setEditor(undefined);
    if (page === 'questions' && !githubImportOpen) updateSearch({ record: id });
    else showPage('questions', { record: id });
  }

  function newQuestion() {
    registerOrigin.current = 'register-new-question';
    setNotice(undefined);
    if (page === 'questions') updateSearch({ record: 'new' });
    else showPage('questions', { record: 'new' });
  }

  function afterChange() {
    setRevisionKey((value) => value + 1);
    void refresh().catch((failure) => setError(message(failure)));
  }

  function saved(revision: Revision, warning?: string) {
    setEditor(revision);
    dirtyEditor.current = false;
    if (search.get('record') === 'new') updateSearch({ record: revision.questionId }, true);
    setNotice({ text: warning ?? statusText[revision.status] + ' · ' + t('savedNotice'), warning: Boolean(warning) });
    afterChange();
  }

  function showPage(value: Section, changes: SearchChanges = {}) {
    writeLocation(new URLSearchParams(Object.entries({ desk: value === 'dashboard' ? undefined : value, ...changes })
      .flatMap(([key, item]) => item ? [[key, item]] : [])));
    setNavOpen(false);
    setNotice(undefined);
    requestAnimationFrame(() => heading.current?.focus());
    if (value === 'dashboard') void refresh().catch((failure) => setError(message(failure)));
  }

  const canReadQuestions = can('question.read');
  const canOpenExplanations = ['question.explanation.edit', 'question.explanation.assign', 'question.review'].some(can);
  const canReadReports = can('report.read');
  const overviewSection = { value: 'dashboard' as Section, label: t('navDashboard'), enabled: true };
  const sections: { value: Section; label: string; enabled: boolean }[] = [
    overviewSection,
    { value: 'questions', label: t('navQuestions'), enabled: canReadQuestions },
    { value: 'catalog', label: t('navCatalog'), enabled: can('catalog:write') || canReadQuestions },
    { value: 'explanations', label: t('navExplanations'), enabled: canOpenExplanations },
    { value: 'reports', label: t('navReports'), enabled: canReadReports },
    { value: 'competitions', label: t('navCompetitions'), enabled: can('competition.manage') },
    { value: 'payments', label: t('navPayments'), enabled: ['payment.read', 'product.manage'].some(can) },
    { value: 'support', label: t('navSupport'), enabled: can('support.manage') },
    { value: 'people', label: t('navPeople'), enabled: can('admin.manage') },
    { value: 'audit', label: t('navAudit'), enabled: can('audit.read') },
  ];
  const activeSection = sections.find((section) => section.value === page && section.enabled) ?? overviewSection;
  const activePage = activeSection.value;
  const hasWorkspace = !loading && !!account?.permissions.includes('admin:read');
  const githubImportOpen = activePage === 'questions' && search.get('import') === 'github' && can('question.create');
  const record = hasWorkspace && activePage === 'questions' && !githubImportOpen ? search.get('record') : null;
  const editor = record === 'new' && can('question.create') ? null
    : record && loadedEditor?.questionId === record ? loadedEditor : undefined;
  const navigationLocked = opening || editor !== undefined;
  const queueLocation = { search, updateSearch };

  useEffect(() => {
    if (!record || record === 'new' || loadedEditor?.questionId === record) {
      setOpening(false);
      if (!record) setEditor(undefined);
      return;
    }
    registerOrigin.current = 'register-question-' + record;
    const request = new AbortController();
    setOpening(true);
    setError('');
    void api<Revision>('/admin/questions/' + encodeURIComponent(record), { signal: request.signal })
      .then(result => { if (!request.signal.aborted) setEditor(result); })
      .catch(failure => { if (!request.signal.aborted) setError(message(failure)); })
      .finally(() => { if (!request.signal.aborted) setOpening(false); });
    return () => request.abort();
  }, [record, loadedEditor?.questionId, revisionKey]);

  return <>
    <a className="skip" href="#workspace">{t('skipContent')}</a>
    <header className="bar">
      <div className="bar-inner">
        <div className="flex items-center gap-3">
          <Brand />
          {hasWorkspace && (
            <div className="hidden md:flex items-center gap-2 pl-4 text-sm text-slate-400 border-l border-slate-200">
              <span className="text-slate-400">{t('adminBreadcrumb')}</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
              <span className="font-semibold text-slate-700">{activeSection.label}</span>
            </div>
          )}
        </div>
        <div className="account">
          <LanguageToggle />
          {email && (
            <div className="account-badge">
              <div className="account-avatar">{email.charAt(0)}</div>
              <span lang="en" title={email}>{email}</span>
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              if (auth) void signOut(auth).catch(() => setError('Unable to sign out. Try again.'));
            }}
          >
            <LogOut className="w-3.5 h-3.5 text-slate-500" />
            <span>{t('signOut')}</span>
          </Button>
        </div>
      </div>
    </header>

    <div className={hasWorkspace ? 'workspace-shell' : undefined}>
      {hasWorkspace && <aside className="admin-rail" onKeyDown={(event) => {
        if (event.key === 'Escape' && navOpen) {
          setNavOpen(false);
          menuTrigger.current?.focus();
        }
      }}>
        <Button
          variant="outline"
          ref={menuTrigger}
          className="nav-trigger"
          aria-expanded={navOpen}
          aria-controls="admin-nav"
          onClick={() => setNavOpen((open) => !open)}
        >
          <div className="flex items-center gap-2">
            <Menu className="w-4 h-4" />
            <span>{t('mainNav')}</span>
          </div>
          <ChevronRight className={`w-4 h-4 transition-transform ${navOpen ? 'rotate-90' : ''}`} />
        </Button>

        <nav id="admin-nav" className="nav" data-open={navOpen} aria-label={t('mainNav')}>
          <div className="nav-section-title">{t('mainNav')}</div>
          {sections.filter(({ enabled }) => enabled).map(({ value }) => {
            const Icon = sectionIcons[value] ?? LayoutDashboard;
            const isCurrent = activePage === value;
            const label = t(sectionKeyMap[value]);
            return (
              <button
                key={value}
                type="button"
                aria-current={isCurrent ? 'page' : undefined}
                disabled={navigationLocked}
                onClick={() => showPage(value)}
              >
                <Icon className="nav-icon" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </aside>}

      <main id="workspace" className="workspace" tabIndex={-1}>
        <div className="workspace-heading">
          <h1 ref={heading} tabIndex={-1}>{hasWorkspace ? activeSection.label : t('loginTitle')}</h1>
          {hasWorkspace && activePage === 'dashboard' && canReadQuestions && can('question.create') && (
            <Button
              disabled={opening || !catalog.some((subject) => subject.topics.length > 0)}
              onClick={newQuestion}
              className="gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>{t('newQuestionBtn')}</span>
            </Button>
          )}
        </div>

        {error && (
          <div className="banner" role="alert">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
            <Button variant="outline" size="sm" disabled={loading} onClick={() => { setError(''); afterChange(); }}>
              <RefreshCw className="w-3.5 h-3.5 mr-1" />
              <span>{t('retry')}</span>
            </Button>
          </div>
        )}

        {notice && (
          <div className={(notice.warning ? 'draft-guidance' : 'notice') + ' flex items-center gap-2.5'}
            role={notice.warning ? 'alert' : 'status'}>
            {notice.warning
              ? <AlertCircle className="w-4 h-4 shrink-0" />
              : <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 mt-6" role="status" aria-label={t('loading')}>
            <div className="h-32 rounded-xl skeleton" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="h-64 rounded-xl skeleton" />
              <div className="h-64 rounded-xl skeleton" />
            </div>
          </div>
        ) : !account?.permissions.includes('admin:read') ? (
          !error && (
            <div className="p-8 text-center bg-white rounded-xl border border-slate-200 mt-6 shadow-sm">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
              <p className="font-semibold text-slate-800 text-lg">{t('noPermissionTitle')}</p>
              <p className="text-sm text-slate-500 mt-1">{t('noPermissionDesc')}</p>
            </div>
          )
        ) : <>
          {activePage === 'dashboard' && dashboard && (
            <AdminOverview
              dashboard={dashboard}
              opening={opening}
              onQuestion={canReadQuestions ? (id) => void open(id) : undefined}
              onReview={canReadQuestions ? () => showPage('questions', { status: 'IN_REVIEW' }) : undefined}
              onExplanations={canOpenExplanations ? () => showPage('explanations', { mine: 'true' }) : undefined}
              onReports={canReadReports ? () => showPage('reports', { mine: 'true', status: 'OPEN' }) : undefined}
              onAccounts={can('admin.manage') ? () => showPage('people') : undefined}
            />
          )}

          <Suspense fallback={<div role="status" aria-label={t('loading')} className="h-64 rounded-xl skeleton mt-6" />}>
            {activePage === 'catalog' && <Catalog catalog={catalog} writable={can('catalog:write')} reload={() => refresh()} />}
            {githubImportOpen && <GitHubQuestionImport
              catalog={catalog}
              canCatalog={can('catalog:write')}
              onBack={() => {
                updateSearch({ import: undefined });
                requestAnimationFrame(() => document.getElementById('register-github-import')?.focus());
              }}
              onChange={afterChange}
              onDrafts={(topicId) => showPage('questions', { status: 'DRAFT', topicId })}
              onQuestion={open}
            />}
            {activePage === 'questions' && !githubImportOpen && <div className={editor === undefined ? 'question-desk' : 'question-desk with-editor'}>
              <QuestionRegister
                {...queueLocation}
                catalog={catalog}
                can={can}
                userId={account.id}
                locked={editor !== undefined || opening}
                selectedId={editor?.questionId}
                revisionKey={revisionKey}
                onNew={newQuestion}
                githubImportLabel={githubImportLabels[lang].title}
                onGitHubImport={() => {
                  updateSearch({ import: 'github' });
                  heading.current?.focus();
                }}
                onOpen={open}
                onBatch={afterChange}
              />
              {editor !== undefined && <QuestionEditor
                key={editor ? editor.questionId + ':' + editor.version : 'new'}
                revision={editor}
                catalog={catalog}
                can={can}
                userId={account.id}
                onSaved={saved}
                onDirtyChange={onDirtyChange}
                onReports={(id) => { setEditor(undefined); showPage('reports', { questionId: id }); }}
                onClose={() => {
                  setEditor(undefined);
                  updateSearch({ record: undefined });
                  setNotice(undefined);
                  requestAnimationFrame(() => {
                    const origin = document.getElementById(registerOrigin.current);
                    const target = origin && !origin.matches(':disabled') ? origin : document.getElementById('register-title');
                    target?.focus();
                  });
                }}
              />}
            </div>}
            {activePage === 'reports' && <ReportInbox {...queueLocation} can={can} catalog={catalog} onEdit={open} />}
            {activePage === 'explanations' && <ExplanationDesk {...queueLocation} can={can} userId={account.id} onEdit={open} />}
            {activePage === 'people' && <People {...queueLocation} userId={account.id} />}
            {activePage === 'audit' && <AuditLog />}
            {activePage === 'competitions' && <CompetitionDesk subjects={catalog} />}
            {activePage === 'payments' && <PaymentDesk {...queueLocation} can={can} actor={account.id} subjects={catalog} />}
            {activePage === 'support' && <SupportDesk {...queueLocation} userId={account.id} />}
          </Suspense>
        </>}
      </main>
    </div>
  </>;
}

function App() {
  const [user, setUser] = useState<User | null | undefined>();
  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, setUser);
  }, []);

  if (auth && user === undefined) {
    return (
      <main className="workspace">
        <div className="h-48 rounded-xl skeleton mt-12 max-w-lg mx-auto" />
      </main>
    );
  }
  return (
    <I18nProvider>
      {user ? <Workspace key={user.uid} email={user.email} /> : <Login />}
    </I18nProvider>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Admin root is missing');
createRoot(root).render(<StrictMode><App /></StrictMode>);
