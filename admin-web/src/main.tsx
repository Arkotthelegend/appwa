import './styles.css';
import { lazy, StrictMode, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut, type User } from '@firebase/auth';
import {
  LayoutDashboard,
  Languages,
  Download,
  Settings,
  Bell,
  HelpCircle,
  BookOpen,
  NotebookPen,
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
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { api, auth, message, type Dashboard, type Revision, type Subject } from './api';
import type { SearchChanges } from './adminLocation';
import type { NewQuestionDefaults } from './QuestionEditor';
import { Button } from './components/ui/button';
import { bulkQuestionLabels } from './bulkQuestionLabels';
import { githubImportLabels } from './githubImportLabels';
import { AdminLoading } from './AdminLoading';
import { AdminNotificationCenter } from './AdminNotifications';
import { ThemeToggle } from './ThemeToggle';
import { useWorkspaceResource } from './useWorkspaceResource';
import type { SalesTotals } from './PaymentSales';
import { I18nProvider, LanguageToggle, useI18n, type Translations } from './i18n';

const AdminOverview = lazy(() => import('./AdminOverview').then(({ AdminOverview }) => ({ default: AdminOverview })));
const Catalog = lazy(() => import('./Catalog').then(({ Catalog }) => ({ default: Catalog })));
const SupportDesk = lazy(() => import('./SupportDesk').then(({ SupportDesk }) => ({ default: SupportDesk })));
const QuestionRegister = lazy(() => import('./QuestionRegister').then(({ QuestionRegister }) => ({ default: QuestionRegister })));
const AuditLog = lazy(() => import('./AccountsAuditDesk').then(({ AuditLog }) => ({ default: AuditLog })));
const ExplanationDesk = lazy(() => import('./WorkflowPanels').then(({ ExplanationDesk }) => ({ default: ExplanationDesk })));
const People = lazy(() => import('./AccountsAuditDesk').then(({ People }) => ({ default: People })));
const CompetitionDesk = lazy(() => import('./CompetitionDesk').then(({ CompetitionDesk }) => ({ default: CompetitionDesk })));
const PaymentDesk = lazy(() => import('./PaymentDesk').then(({ PaymentDesk }) => ({ default: PaymentDesk })));
const QuestionEditor = lazy(() => import('./QuestionEditor').then(({ QuestionEditor }) => ({ default: QuestionEditor })));
const BulkQuestionCreator = lazy(() => import('./BulkQuestionCreator').then(({ BulkQuestionCreator }) => ({ default: BulkQuestionCreator })));
const GitHubQuestionImport = lazy(() => import('./GitHubQuestionImport').then(({ GitHubQuestionImport }) => ({ default: GitHubQuestionImport })));
const AppSettingsDesk = lazy(() => import('./AppSettingsDesk'));
const AnnouncementsDesk = lazy(() => import('./AnnouncementsDesk'));
const NotesDesk = lazy(() => import('./NotesDesk'));
const GrammarDesk = lazy(() => import('./GrammarDesk').then(({ GrammarDesk }) => ({ default: GrammarDesk })));

function Brand() {
  const { t } = useI18n();
  return (
    <div className="brand">
      <div className="brand-icon-wrapper">
        <img src="/reed-logo.png" alt="" width="30" height="30" />
      </div>
      <div className="brand-wordmark">
        <span translate="no">{t('brandName')}</span>
        <span className="brand-badge">{t('adminBadge')}</span>
      </div>
    </div>
  );
}

type LoginErrorKey = 'loginError' | 'googleSignInError' | 'googlePopupBlocked' | 'googleDomainUnauthorized';

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.0 24.0 0 0 0 0 21.56l7.98-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function Login({
  notice,
  onClearNotice,
}: {
  notice: 'restricted' | null;
  onClearNotice: () => void;
}) {
  const { t } = useI18n();
  const [errorKey, setErrorKey] = useState<LoginErrorKey | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setErrorKey(null);
    onClearNotice();
    try {
      await signInWithEmailAndPassword(auth, String(fields.get('email')).trim(), String(fields.get('password')));
    } catch {
      setErrorKey('loginError');
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    if (!auth || busy) return;
    setBusy(true);
    setErrorKey(null);
    onClearNotice();
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (failure) {
      const code = typeof failure === 'object' && failure !== null && 'code' in failure ? String(failure.code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setErrorKey('googlePopupBlocked');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorKey('googleDomainUnauthorized');
      } else {
        setErrorKey('googleSignInError');
      }
    } finally {
      setBusy(false);
    }
  }

  const visibleError = errorKey ? t(errorKey) : notice === 'restricted' ? t('adminOnlyLoginError') : null;

  return (
    <main className="login">
      <div className="section-head">
        <Brand />
        <div className="actions"><LanguageToggle /><ThemeToggle /></div>
      </div>

      <div className="stack">
        <h1>{t('loginTitle')}</h1>

        {auth ? (
          <div className="stack">
            <form className="stack" onSubmit={signIn}>
              <label>
                <span>{t('emailLabel')}</span>
                <input
                  required
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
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
            </form>

            <div className="login-divider" role="separator">
              <span>{t('orDivider')}</span>
            </div>

            <Button
              type="button"
              variant="outline"
              disabled={busy}
              className="w-full google-signin-btn"
              onClick={() => void signInWithGoogle()}
            >
              <GoogleMark />
              <span>{t('continueWithGoogle')}</span>
            </Button>

            <p className="muted text-xs text-center">{t('adminOnlyLoginHint')}</p>

            {visibleError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{visibleError}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm" role="status">
            <p className="font-medium">{t('notConfigured')}</p>
          </div>
        )}
      </div>
    </main>
  );
}

type Section = 'notes' | 'app-settings' | 'app-text' | 'app-release' | 'announcements' | 'dashboard' | 'questions' | 'grammar' | 'catalog' | 'explanations' | 'reports' | 'people' | 'audit' | 'competitions' | 'payments' | 'support';
type Account = { id: string; permissions: string[]; superadmin?: boolean };

const sectionIcons: Record<Section, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  questions: HelpCircle,
  notes: NotebookPen,
  grammar: BookOpen,
  'app-settings': Settings,
  'app-text': Languages,
  'app-release': Download,
  announcements: Bell,
  catalog: FolderTree,
  explanations: FileText,
  reports: AlertTriangle,
  competitions: Trophy,
  payments: CreditCard,
  support: LifeBuoy,
  people: Users,
  audit: ShieldCheck,
};

const navigation: { title?: keyof Translations; sections: Section[] }[] = [
  { sections: ['dashboard'] },
  { title: 'navContent', sections: ['questions', 'notes', 'grammar'] },
  { title: 'navOperations', sections: ['competitions', 'payments', 'support', 'announcements'] },
  { title: 'navAdministration', sections: ['people', 'app-settings'] },
];

function Workspace({
  email,
  initialAccount,
  onRevoked,
}: {
  email: string | null;
  initialAccount: Account;
  onRevoked: () => void;
}) {
  const { t, lang, statusText, localize } = useI18n();
  const [account, setAccount] = useState<Account>(initialAccount);
  const [accountRetry, setAccountRetry] = useState(0);
  const [location, setLocation] = useState(window.location.search);
  const acceptedLocation = useRef(location);
  const search = new URLSearchParams(location);
  const page = search.get('desk') ?? 'dashboard';
  const [navOpen, setNavOpen] = useState(false);
  const [loadedEditor, setEditor] = useState<Revision>();
  const [newQuestionDefaults, setNewQuestionDefaults] = useState<NewQuestionDefaults>();
  const dirtyEditor = useRef(false);
  const onDirtyChange = useCallback((dirty: boolean) => { dirtyEditor.current = dirty; }, []);
  const [revisionKey, setRevisionKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [accountError, setAccountError] = useState('');
  const [notice, setNotice] = useState<{ status: Revision['status']; warning?: string }>();
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const registerOrigin = useRef('register-title');
  const heading = useRef<HTMLHeadingElement>(null);
  const can = (permission: string) => account.permissions.includes(permission);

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

  useEffect(() => {
    const request = new AbortController();
    let checking = false;
    const load = async () => {
      if (checking) return;
      checking = true;
      try {
        const current = await api<Account>('/me', { signal: request.signal });
        if (!request.signal.aborted) {
          if (!current.permissions.includes('admin:read')) {
            onRevoked();
            return;
          }
          setAccount(previous => previous.id === current.id && previous.superadmin === current.superadmin &&
            previous.permissions.join() === current.permissions.join() ? previous : current);
          setAccountError('');
        }
      } catch (failure) {
        if (!request.signal.aborted) setAccountError(message(failure));
      } finally {
        checking = false;
        if (!request.signal.aborted) setLoading(false);
      }
    };
    if (accountRetry > 0) void load();
    window.addEventListener('focus', load);
    return () => { request.abort(); window.removeEventListener('focus', load); };
  }, [accountRetry, onRevoked]);

  function open(id: string) {
    registerOrigin.current = 'register-question-' + id;
    setError('');
    setNotice(undefined);
    setEditor(undefined);
    setNewQuestionDefaults(undefined);
    if (page === 'questions' && !githubImportOpen && !bulkCreateOpen && !questionCatalogOpen) updateSearch({ record: id });
    else showPage('questions', { record: id });
  }

  function newQuestion(defaults?: NewQuestionDefaults) {
    registerOrigin.current = 'register-new-question';
    setNotice(undefined);
    setNewQuestionDefaults(defaults);
    if (page === 'questions' && !githubImportOpen && !bulkCreateOpen && !questionCatalogOpen) updateSearch({ record: 'new' });
    else showPage('questions', { record: 'new' });
  }

  function openBulkCreate(defaults?: NewQuestionDefaults) {
    registerOrigin.current = 'register-bulk-add';
    setNotice(undefined);
    setEditor(undefined);
    setNewQuestionDefaults(defaults);
    const ranked = search.get('ranked') === 'true' ? 'true' : undefined;
    showPage('questions', { view: 'bulk', ranked });
  }

  function afterChange() {
    setRevisionKey((value) => value + 1);
    dashboardData.invalidate();
    catalogData.invalidate();
    if (activePage === 'questions') void catalogData.load(true).catch(() => { /* Keep existing catalog counts on transient failure. */ });
  }

  function saved(revision: Revision, warning?: string) {
    setEditor(revision);
    dirtyEditor.current = false;
    if (search.get('record') === 'new') updateSearch({ record: revision.questionId }, true);
    setNotice({ status: revision.status, warning });
    afterChange();
  }

  function showPage(value: Section, changes: SearchChanges = {}) {
    writeLocation(new URLSearchParams(Object.entries({ desk: value === 'dashboard' ? undefined : value, ...changes })
      .flatMap(([key, item]) => item ? [[key, item]] : [])));
    setNavOpen(false);
    setNotice(undefined);
    requestAnimationFrame(() => heading.current?.focus());
    if (value === 'dashboard' && ['reports', 'explanations'].includes(activePage)) dashboardData.invalidate();
  }

  const canReadQuestions = can('question.read');
  const canReadNotes = can('note.read');
  const canManageNotes = can('note.manage');
  const canPublishQuestions = can('question.publish') || can('question.publish_own');
  const canDirectPublish = Boolean(account?.superadmin || can('question.self_approve') || can('question.publish_own'));
  const canOpenExplanations = ['question.explanation.edit', 'question.explanation.assign', 'question.review'].some(can);
  const canReadReports = can('report.read');
  const canSupport = can('support.manage');
  const canManageAdmin = can('admin.manage');
  const canRelease = Boolean(account?.superadmin && canManageAdmin);
  const canReadAudit = can('audit.read');
  const overviewSection = { value: 'dashboard' as Section, label: t('navDashboard'), enabled: true };
  const sections: { value: Section; label: string; enabled: boolean }[] = [
    overviewSection,
    { value: 'questions', label: t('navQuestions'), enabled: canReadQuestions },
    { value: 'app-settings', label: lang === 'en' ? 'App settings' : 'အက်ပ် ဆက်တင်များ', enabled: canManageAdmin },
    { value: 'app-text', label: lang === 'en' ? 'App text' : 'အက်ပ်စာသားများ', enabled: canManageAdmin },
    { value: 'app-release', label: lang === 'en' ? 'App updates' : 'အက်ပ် အပ်ဒိတ်များ', enabled: canRelease },
    { value: 'announcements', label: lang === 'en' ? 'Notices' : 'အသိပေးချက်များ', enabled: canManageAdmin },
    { value: 'notes', label: lang === 'en' ? 'Notes' : 'မှတ်စုများ', enabled: canReadNotes },
    { value: 'grammar', label: t('navGrammar'), enabled: canReadNotes },
    { value: 'catalog', label: t('navCatalog'), enabled: can('catalog:write') || canReadQuestions },
    { value: 'explanations', label: t('navExplanations'), enabled: canOpenExplanations },
    { value: 'reports', label: t('navReports'), enabled: canReadReports },
    { value: 'competitions', label: t('navCompetitions'), enabled: can('competition.manage') },
    { value: 'payments', label: t('navPayments'), enabled: ['payment.read', 'product.manage'].some(can) },
    {
      value: 'support',
      label: canSupport && canReadReports
        ? (lang === 'en' ? 'Support & Reports' : 'အကူအညီနှင့် တိုင်ကြားချက်များ')
        : canSupport
          ? t('navSupport')
          : t('navReports'),
      enabled: canSupport || canReadReports,
    },
    {
      value: 'people',
      label: canManageAdmin && canReadAudit ? (lang === 'en' ? 'Accounts & Audit' : 'အကောင့်နှင့် မှတ်တမ်း') : t('navPeople'),
      enabled: canManageAdmin || canReadAudit,
    },
    { value: 'audit', label: t('navAudit'), enabled: canReadAudit },
  ];
  const activeSection = sections.find((section) => section.value === page && section.enabled) ?? overviewSection;
  const activePage = activeSection.value;
  const hasWorkspace = !loading && !!account?.permissions.includes('admin:read');
  const scope = hasWorkspace && account ? [account.id, ...account.permissions].join() : undefined;
  const needsCatalog =
    ['catalog', 'questions', 'reports', 'competitions', 'payments'].includes(activePage) ||
    (activePage === 'support' && (search.get('view') === 'reports' || !canSupport));
  const dashboardData = useWorkspaceResource<Dashboard>('/admin/dashboard', scope, hasWorkspace, 30_000, 60_000);
  const canSeeSales = can('payment.read') && can('admin.manage');
  const salesData = useWorkspaceResource<SalesTotals>('/admin/payment-sales?summary=1', scope,
    hasWorkspace && activePage === 'dashboard' && canSeeSales, 30_000);
  const catalogData = useWorkspaceResource<Subject[]>('/admin/catalog', scope, hasWorkspace && needsCatalog, 120_000);
  const catalog = catalogData.data ?? [];
  const deskError = activePage === 'dashboard' ? dashboardData.error : needsCatalog ? catalogData.error : undefined;
  const visibleError = accountError || error || deskError;
  const dashboardPending = hasWorkspace && activePage === 'dashboard' && !dashboardData.data && !dashboardData.error;
  const refreshDashboard = () => {
    dashboardData.invalidate();
    void dashboardData.load(true).catch(() => { /* Shown by desk error banner if on overview. */ });
  };
  const navBadges: Partial<Record<Section, number>> = dashboardData.data ? {
    support: (dashboardData.data.openTickets ?? 0) + (dashboardData.data.openReports ?? 0),
    payments: dashboardData.data.pendingPayments ?? 0,
    ...(canReadQuestions ? { questions: dashboardData.data.awaitingReview + (dashboardData.data.approved ?? 0) } : {}),
  } : {};
  const githubImportOpen = activePage === 'questions' && search.get('import') === 'github' && can('question.create');
  const bulkCreateOpen = activePage === 'questions' && search.get('view') === 'bulk' && can('question.create');
  const questionCatalogOpen = (activePage === 'questions' && search.get('view') === 'catalog' && (can('catalog:write') || canReadQuestions)) || activePage === 'catalog';
  const record = hasWorkspace && activePage === 'questions' && !githubImportOpen && !bulkCreateOpen && !questionCatalogOpen ? search.get('record') : null;
  const editor = record === 'new' && can('question.create') ? null
    : record && loadedEditor?.questionId === record ? loadedEditor : undefined;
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
        <Brand />
        <div className="account">
          <LanguageToggle />
          {hasWorkspace && (
            <AdminNotificationCenter
              dashboard={dashboardData.data}
              loadedAt={dashboardData.loadedAt}
              onRefresh={refreshDashboard}
              onSupport={canSupport ? () => showPage('support', { status: 'OPEN' }) : undefined}
              onReports={canReadReports ? () => showPage('support', { view: 'reports', status: 'OPEN' }) : undefined}
              onPayments={can('payment.read') ? () => showPage('payments', { status: 'SUBMITTED' }) : undefined}
              onReview={canReadQuestions ? () => showPage('questions', { status: 'IN_REVIEW' }) : undefined}
              onPublish={canReadQuestions && canPublishQuestions ? () => showPage('questions', { status: 'APPROVED' }) : undefined}
              onDailyExamAutomation={can('competition.manage') ? () => showPage('competitions') : undefined}
            />
          )}
          <ThemeToggle />
          {email && (
            <div className="account-badge">
              <span lang="en" title={email}>{email}</span>
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              if (auth) void signOut(auth).catch(() => setError('အကောင့်ထွက်၍ မရပါ။ ထပ်စမ်းပါ။'));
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
          {navigation.map(({ title, sections: members }) => {
            const entries = sections.filter(({ value, enabled }) => enabled && members.includes(value));
            if (!entries.length) return null;
            return <div className="nav-group" key={title ?? 'home'}>
              {title && <p className="nav-section-title">{t(title)}</p>}
              {entries.map(({ value, label }) => {
                const Icon = sectionIcons[value];
                const badge = navBadges[value] ?? 0;
                return <a key={value} href={value === 'dashboard' ? window.location.pathname : '?desk=' + value}
                  aria-current={
                    activePage === value ||
                    (value === 'questions' && activePage === 'catalog') ||
                    (value === 'support' && activePage === 'reports') ||
                    (value === 'people' && activePage === 'audit') ||
                    (value === 'app-settings' && (activePage === 'app-release' || activePage === 'app-text'))
                      ? 'page'
                      : undefined
                  }
                  onClick={(event) => {
                    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                    event.preventDefault();
                    if (dirtyEditor.current && !window.confirm(t('unsavedWarning'))) return;
                    dirtyEditor.current = false;
                    showPage(value);
                  }}>
                  <Icon className="nav-icon" aria-hidden="true" />
                  <span className="nav-label">{label}</span>
                  {badge > 0 && <span className={`nav-badge ${value === 'support' || value === 'payments' ? 'is-urgent' : ''}`}>{badge > 99 ? '99+' : badge}</span>}
                </a>;
              })}
            </div>;
          })}
        </nav>
      </aside>}

      <main id="workspace" className="workspace" tabIndex={-1}>
        {!loading && <div className="workspace-heading">
          <h1 ref={heading} tabIndex={-1}>{hasWorkspace ? activeSection.label : t('loginTitle')}</h1>
        </div>}

        {visibleError && (
          <div className="banner" role="alert">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{localize(visibleError)}</span>
            </div>
            <Button variant="outline" size="sm" disabled={loading} onClick={() => {
              if (accountError) { setAccountRetry(value => value + 1); return; }
              if (error) { setError(''); setRevisionKey(value => value + 1); return; }
              const retry = activePage === 'dashboard' ? dashboardData.load : catalogData.load;
              void retry(true).catch(() => { /* The desk will show the error. */ });
            }}>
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
            <span>{notice.warning ? t('saveAndSubmitFailed') + ' ' + localize(notice.warning)
              : statusText[notice.status] + ' · ' + t('savedNotice')}</span>
          </div>
        )}

        {loading || dashboardPending ? (
          <AdminLoading phase={loading ? 'connecting' : 'dashboard'} />
        ) : !account?.permissions.includes('admin:read') ? (
          !visibleError && (
            <div className="p-8 text-center bg-card rounded-xl border border-slate-200 mt-6 shadow-sm">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
              <p className="font-semibold text-slate-800 text-lg">{t('noPermissionTitle')}</p>
              <p className="text-sm text-slate-500 mt-1">{t('noPermissionDesc')}</p>
            </div>
          )
        ) : <>
          <Suspense fallback={<div role="status" aria-label={t('loading')} className="h-64 rounded-xl skeleton mt-6" />}>
            {activePage === 'dashboard' && dashboardData.data && (
              <AdminOverview
                dashboard={dashboardData.data}
                opening={opening}
                lastLoadedAt={dashboardData.loadedAt}
                onRefresh={refreshDashboard}
                onQuestion={canReadQuestions ? (id) => void open(id) : undefined}
                onReview={canReadQuestions ? () => showPage('questions', { status: 'IN_REVIEW' }) : undefined}
                onPublish={canReadQuestions && canPublishQuestions ? () => showPage('questions', { status: 'APPROVED' }) : undefined}
                onNotes={canReadNotes ? () => showPage('notes') : undefined}
                onGrammar={canReadNotes ? () => showPage('grammar') : undefined}
                onReports={canReadReports ? () => showPage('support', { view: 'reports', mine: 'true', status: 'OPEN' }) : undefined}
                onOpenReportsAll={canReadReports ? () => showPage('support', { view: 'reports', status: 'OPEN' }) : undefined}
                onPayments={can('payment.read') ? () => showPage('payments', { status: 'SUBMITTED' }) : undefined}
                sales={canSeeSales ? salesData.data : undefined}
                salesFailed={canSeeSales && !!salesData.error}
                onSales={canSeeSales ? () => showPage('payments', { view: 'sales' }) : undefined}
                onSupport={can('support.manage') ? () => showPage('support', { status: 'OPEN' }) : undefined}
                onAccounts={can('admin.manage') ? () => showPage('people') : undefined}
                onDailyExamAutomation={can('competition.manage') ? () => showPage('competitions') : undefined}
              />
            )}

            {(activePage === 'questions' || activePage === 'catalog') && (
              <div className="desk-tabs mb-4" role="group" aria-label={t('navQuestions')}>
                {canReadQuestions && (
                  <button
                    type="button"
                    aria-current={!questionCatalogOpen && !bulkCreateOpen && !githubImportOpen ? 'page' : undefined}
                    onClick={() => {
                      if (dirtyEditor.current && !window.confirm(t('unsavedWarning'))) return;
                      dirtyEditor.current = false;
                      showPage('questions');
                    }}
                  >
                    {t('navQuestions')}
                  </button>
                )}
                {(can('catalog:write') || canReadQuestions) && (
                  <button
                    type="button"
                    aria-current={questionCatalogOpen ? 'page' : undefined}
                    onClick={() => {
                      if (dirtyEditor.current && !window.confirm(t('unsavedWarning'))) return;
                      dirtyEditor.current = false;
                      showPage('questions', { view: 'catalog' });
                    }}
                  >
                    {t('navCatalog')}
                  </button>
                )}
                {can('question.create') && (
                  <button
                    type="button"
                    aria-current={bulkCreateOpen ? 'page' : undefined}
                    onClick={() => {
                      if (dirtyEditor.current && !window.confirm(t('unsavedWarning'))) return;
                      dirtyEditor.current = false;
                      openBulkCreate();
                    }}
                  >
                    {bulkQuestionLabels[lang].tabLabel}
                  </button>
                )}
                {can('question.create') && (
                  <button
                    type="button"
                    aria-current={githubImportOpen ? 'page' : undefined}
                    onClick={() => {
                      if (dirtyEditor.current && !window.confirm(t('unsavedWarning'))) return;
                      dirtyEditor.current = false;
                      showPage('questions', { import: 'github' });
                    }}
                  >
                    {githubImportLabels[lang].title}
                  </button>
                )}
              </div>
            )}

            {(questionCatalogOpen && !catalogData.data && !catalogData.error) &&
              <div role="status" aria-label={t('loading')} className="h-64 rounded-xl skeleton" />}
            {questionCatalogOpen && catalogData.data && <Catalog catalog={catalog} writable={can('catalog:write')}
              reload={() => catalogData.load(true)}
              onOpenSubject={canReadQuestions ? (subjectId) => {
                const matched = catalog.find((s) => s.id === subjectId);
                showPage('questions', {
                  subjectId,
                  curriculumSubject: matched?.curriculumSubject ?? undefined,
                  schoolGrade: matched?.schoolGrade ?? undefined,
                });
              } : undefined} />}
            {githubImportOpen && <GitHubQuestionImport
              catalog={catalog}
              canCatalog={can('catalog:write')}
              superadmin={account.superadmin === true}
              canDirectPublish={canDirectPublish}
              rankedOnly={search.get('ranked') === 'true' && can('competition.manage')}
              onBack={() => {
                updateSearch({ import: undefined, ranked: undefined });
                requestAnimationFrame(() => document.getElementById('register-github-import')?.focus());
              }}
              onChange={() => {
                afterChange();
                void catalogData.load(true).catch(() => { /* The desk will show the error. */ });
              }}
              onDrafts={(topicId) => showPage('questions', { status: 'DRAFT', topicId })}
              onQuestion={open}
            />}
            {(bulkCreateOpen && !catalogData.data && !catalogData.error) &&
              <div role="status" aria-label={t('loading')} className="h-64 rounded-xl skeleton" />}
            {bulkCreateOpen && catalogData.data && <BulkQuestionCreator
              catalog={catalog}
              can={can}
              superadmin={account.superadmin === true}
              initialDefaults={newQuestionDefaults}
              initialRanked={search.get('ranked') === 'true' && can('competition.manage')}
              onBack={() => {
                setNewQuestionDefaults(undefined);
                updateSearch({ view: undefined, ranked: undefined });
                requestAnimationFrame(() => document.getElementById('register-bulk-add')?.focus());
              }}
              onChange={() => {
                afterChange();
                void catalogData.load(true).catch(() => { /* Keep existing catalog counts on transient failure. */ });
              }}
              onOpenQuestion={open}
              onViewQueue={(topicId, status) => showPage('questions', { topicId, status })}
              onDirtyChange={onDirtyChange}
            />}
            {activePage === 'questions' && !bulkCreateOpen && !githubImportOpen && !questionCatalogOpen && <div className={editor === undefined ? 'question-desk' : 'question-desk with-editor'}>
              <QuestionRegister
                {...queueLocation}
                catalog={catalog}
                can={can}
                userId={account.id}
                superadmin={account.superadmin === true}
                locked={editor !== undefined || opening}
                selectedId={editor?.questionId}
                revisionKey={revisionKey}
                onNew={newQuestion}
                onBulkNew={openBulkCreate}
                onOpen={open}
                onBatch={afterChange}
              />
              {editor !== undefined && catalogData.data && <QuestionEditor
                key={editor ? editor.questionId + ':' + editor.version : 'new'}
                revision={editor}
                initialRanked={record === 'new' && search.get('ranked') === 'true' && can('competition.manage')}
                initialDefaults={record === 'new' ? newQuestionDefaults : undefined}
                catalog={catalog}
                can={can}
                userId={account.id}
                superadmin={account.superadmin === true}
                onSaved={saved}
                onDirtyChange={onDirtyChange}
                onReports={(id) => { setEditor(undefined); setNewQuestionDefaults(undefined); showPage('support', { view: 'reports', questionId: id }); }}
                onClose={() => {
                  setEditor(undefined);
                  setNewQuestionDefaults(undefined);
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
            {activePage === 'explanations' && <ExplanationDesk {...queueLocation} can={can} userId={account.id} onEdit={open} />}
            {(activePage === 'app-settings' || activePage === 'app-text' || activePage === 'app-release') && (
              <AppSettingsDesk
                canRelease={canRelease}
                canAppText={canManageAdmin}
                view={activePage === 'app-text' || search.get('view') === 'text' ? 'text' : 'release'}
                onViewChange={(view) => {
                  if (dirtyEditor.current && !window.confirm(t('unsavedWarning'))) return;
                  dirtyEditor.current = false;
                  showPage('app-settings', { view });
                }}
                onDirtyChange={onDirtyChange}
              />
            )}
            {activePage === 'announcements' && <AnnouncementsDesk onDirtyChange={onDirtyChange} />}
            {activePage === 'notes' && <NotesDesk {...queueLocation} canWrite={canManageNotes} onDirtyChange={onDirtyChange} />}
            {activePage === 'grammar' && <GrammarDesk canWrite={canManageNotes} onDirtyChange={onDirtyChange} />}
            {(activePage === 'people' || activePage === 'audit') && (
              <section className="stack">
                {canManageAdmin && canReadAudit && (
                  <div className="desk-tabs" role="group" aria-label={t('navPeople')}>
                    <button
                      type="button"
                      aria-current={activePage !== 'audit' && search.get('view') !== 'audit' ? 'page' : undefined}
                      onClick={() => showPage('people')}
                    >
                      {t('navPeople')}
                    </button>
                    <button
                      type="button"
                      aria-current={activePage === 'audit' || search.get('view') === 'audit' ? 'page' : undefined}
                      onClick={() => showPage('people', { view: 'audit' })}
                    >
                      {t('navAudit')}
                    </button>
                  </div>
                )}
                {(activePage === 'audit' || search.get('view') === 'audit' || !canManageAdmin) && canReadAudit ? (
                  <AuditLog
                    {...queueLocation}
                    onAccount={canManageAdmin ? (q) => showPage('people', { q }) : undefined}
                  />
                ) : (
                  <People
                    {...queueLocation}
                    userId={account.id}
                    superadmin={can('payment.read')}
                    onEntitlements={can('entitlement.read') && canManageAdmin ? (id) => showPage('payments', { view: 'entitlements', userId: id }) : undefined}
                    onAudit={canReadAudit ? (q) => showPage('people', { view: 'audit', q }) : undefined}
                  />
                )}
              </section>
            )}
            {activePage === 'competitions' && <CompetitionDesk subjects={catalog}
              superadmin={account.superadmin === true}
              competitionId={search.get('competitionId') ?? undefined}
              view={
                search.get('view') === 'custom'
                  ? 'custom'
                  : search.get('view') === 'submissions'
                    ? 'submissions'
                    : 'automation'
              }
              onDirtyChange={onDirtyChange}
              onViewChange={(view, competitionId) =>
                updateSearch({
                  view: view === 'automation' ? undefined : view,
                  competitionId: view === 'submissions' ? competitionId : undefined,
                  mode: undefined,
                  maker: undefined,
                })
              } />}
            {activePage === 'payments' && <PaymentDesk {...queueLocation} can={can} actor={account.id} subjects={catalog} />}
            {(activePage === 'support' || activePage === 'reports') && (
              <SupportDesk
                {...queueLocation}
                userId={account.id}
                can={can}
                catalog={catalog}
                onEditQuestion={open}
                canSupport={canSupport}
                canReports={canReadReports}
                forcedView={activePage === 'reports' ? 'reports' : undefined}
                openTickets={dashboardData.data?.openTickets}
                openReports={dashboardData.data?.openReports}
                onQueueChange={refreshDashboard}
                onDirtyChange={onDirtyChange}
              />
            )}
          </Suspense>
        </>}
      </main>
    </div>
  </>;
}

function SessionGate() {
  const { t, localize } = useI18n();
  const [user, setUser] = useState<User | null | undefined>(() => (auth ? undefined : null));
  const [account, setAccount] = useState<Account>();
  const [checking, setChecking] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [authNotice, setAuthNotice] = useState<'restricted' | null>(null);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (next) => {
      setUser(next);
      if (!next) {
        setAccount(undefined);
        setSessionError('');
        setChecking(false);
      }
    });
  }, []);

  useEffect(() => {
    if (!user || !auth) return;
    const activeAuth = auth;
    const request = new AbortController();
    setChecking(true);
    setSessionError('');
    void api<Account>('/me', { signal: request.signal })
      .then(async (current) => {
        if (request.signal.aborted) return;
        if (!current.permissions.includes('admin:read')) {
          setAuthNotice('restricted');
          setAccount(undefined);
          await signOut(activeAuth).catch(() => { /* Keep user on login banner. */ });
          return;
        }
        setAuthNotice(null);
        setAccount(current);
      })
      .catch((failure) => {
        if (!request.signal.aborted) setSessionError(message(failure));
      })
      .finally(() => {
        if (!request.signal.aborted) setChecking(false);
      });
    return () => request.abort();
  }, [user, retryCount]);

  const handleRevoked = useCallback(() => {
    setAuthNotice('restricted');
    setAccount(undefined);
    if (auth) void signOut(auth).catch(() => { /* Return to restricted login screen. */ });
  }, []);

  if (auth && (user === undefined || (user && checking && !account && !sessionError))) {
    return <main className="workspace"><AdminLoading phase="session" /></main>;
  }

  if (user && sessionError && !account) {
    return (
      <main className="login">
        <div className="section-head">
          <Brand />
          <div className="actions"><LanguageToggle /><ThemeToggle /></div>
        </div>
        <div className="stack">
          <div className="banner" role="alert">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{localize(sessionError)}</span>
            </div>
          </div>
          <div className="actions">
            <Button onClick={() => setRetryCount((value) => value + 1)}>
              <RefreshCw className="w-3.5 h-3.5 mr-1" />
              <span>{t('retry')}</span>
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (auth) void signOut(auth).catch(() => { /* Keep retry available. */ });
              }}
            >
              <LogOut className="w-3.5 h-3.5 mr-1" />
              <span>{t('signOut')}</span>
            </Button>
          </div>
        </div>
      </main>
    );
  }

  if (user && account) {
    return <Workspace key={user.uid} email={user.email} initialAccount={account} onRevoked={handleRevoked} />;
  }

  return <Login notice={authNotice} onClearNotice={() => setAuthNotice(null)} />;
}

function App() {
  return (
    <I18nProvider>
      <SessionGate />
    </I18nProvider>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Admin root is missing');
createRoot(root).render(<StrictMode><App /></StrictMode>);
