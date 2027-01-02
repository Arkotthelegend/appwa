import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  CreditCard,
  History,
  Search,
  Shield,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import {
  api,
  message,
  personDisplay,
  query,
  type DirectoryUser,
  type NumberedPage,
  type PersonSummary,
  type UserRow,
} from './api';
import { AdminDialog, type AdminDialogState } from './AdminDialog';
import { Button } from './components/ui/button';
import { PAGE_SIZE_OPTIONS, PaginationBar } from './PaginationBar';
import { type QueueLocation } from './adminLocation';
import { useI18n } from './i18n';

function parsePositiveInt(raw: string | null, fallback: number, min = 1, max = 10_000) {
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function normalizePageSize(raw: string | null): number {
  const parsed = parsePositiveInt(raw, 20, 5, 100);
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(parsed) ? parsed : 20;
}

function useNumberedPage<T>(path: string) {
  const [data, setData] = useState<NumberedPage<T>>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [key, setKey] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    setBusy(true);
    setError('');
    api<NumberedPage<T>>(path, { signal: abort.signal })
      .then((result) => {
        if (!abort.signal.aborted) setData(result);
      })
      .catch((failure) => {
        if (!abort.signal.aborted) setError(message(failure));
      })
      .finally(() => {
        if (!abort.signal.aborted) setBusy(false);
      });
    return () => abort.abort();
  }, [path, key]);

  return { data, busy, error, refresh: () => setKey((value) => value + 1) };
}

function shortId(value: string) {
  return value.length > 13 ? value.slice(0, 8) + '…' : value;
}

function yangonToday() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Yangon' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatLastActive(
  raw: string | null | undefined,
  lang: 'en' | 'my',
): { label: string; today: boolean } | null {
  if (!raw) return null;
  const datePart = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  if (datePart === yangonToday()) {
    return { label: lang === 'en' ? 'Active today' : 'ယနေ့ အွန်လိုင်း', today: true };
  }
  const [year, month, day] = datePart.split('-').map(Number);
  const formatted = new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'my-MM', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year!, month! - 1, day!)));
  return {
    label: (lang === 'en' ? 'Last active ' : 'နောက်ဆုံးဝင် ') + formatted,
    today: false,
  };
}

function CopyIdButton({ value, displayText }: { value: string; displayText?: string }) {
  const { lang } = useI18n();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Ignore clipboard errors in restricted contexts. */
    }
  }

  return (
    <button
      type="button"
      className="copy-id-btn"
      onClick={() => void copy()}
      title={value}
      aria-label={(lang === 'en' ? 'Copy ID ' : 'ID ကူးရန် ') + value}
    >
      <code>{displayText ?? shortId(value)}</code>
      {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
      <span className="sr-only" aria-live="polite">
        {copied ? (lang === 'en' ? 'Copied' : 'ကူးပြီးပါပြီ') : ''}
      </span>
      {copied && <span className="copy-id-toast" aria-hidden="true">{lang === 'en' ? 'Copied' : 'ကူးပြီး'}</span>}
    </button>
  );
}

function LedgerSkeleton({ rows = 5 }: { rows?: number }) {
  const { t } = useI18n();
  return (
    <div className="directory-ledger" role="status" aria-label={t('loading')}>
      {Array.from({ length: rows }, (_, idx) => (
        <div key={idx} className="ledger-skeleton-row" aria-hidden="true">
          <div className="skeleton ledger-skeleton-avatar" />
          <div className="ledger-skeleton-lines">
            <div className="skeleton ledger-skeleton-line is-wide" />
            <div className="skeleton ledger-skeleton-line is-mid" />
          </div>
          <div className="skeleton ledger-skeleton-pill" />
        </div>
      ))}
    </div>
  );
}

export function People({
  userId,
  search,
  updateSearch,
  superadmin,
  onEntitlements,
  onAudit,
}: QueueLocation & {
  userId: string;
  superadmin: boolean;
  onEntitlements?: (userId: string) => void;
  onAudit?: (queryTerm: string) => void;
}) {
  const { t, lang } = useI18n();
  const sectionRef = useRef<HTMLElement>(null);
  const adminsOnly = search.get('admins') === 'true';
  const term = search.get('q')?.trim() ?? '';
  const currentPage = parsePositiveInt(search.get('page'), 1);
  const pageSize = normalizePageSize(search.get('pageSize'));
  const [draft, setDraft] = useState(term);

  useEffect(() => {
    setDraft(term);
  }, [term]);

  function changePage(nextPage: number) {
    updateSearch({ page: nextPage <= 1 ? undefined : String(nextPage) });
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function changePageSize(nextSize: number) {
    updateSearch({ pageSize: nextSize === 20 ? undefined : String(nextSize), page: undefined });
  }

  function resetFilters() {
    setDraft('');
    updateSearch({ q: undefined, admins: undefined, page: undefined });
  }

  return (
    <section className="stack" ref={sectionRef}>
      <div className="directory-toolbar">
        <form
          className="directory-search-form"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            updateSearch({ q: draft.trim() || undefined, page: undefined });
          }}
        >
          <div className="directory-search-field">
            <Search size={16} className="directory-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={draft}
              maxLength={254}
              aria-label={t('searchAccounts')}
              placeholder={t('searchAccounts')}
              onChange={(event) => setDraft(event.target.value)}
            />
            {draft && (
              <button
                type="button"
                className="directory-search-clear"
                aria-label={t('clearAccountSearch')}
                onClick={() => {
                  setDraft('');
                  if (term) updateSearch({ q: undefined, page: undefined });
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          <Button type="submit">{t('searchAccountsButton')}</Button>
        </form>

        <div className="directory-filter-group" role="group" aria-label={t('accountFilter')}>
          <button
            type="button"
            className="directory-segment"
            aria-pressed={!adminsOnly}
            onClick={() => updateSearch({ admins: undefined, page: undefined })}
          >
            {t('allAccounts')}
          </button>
          <button
            type="button"
            className="directory-segment"
            aria-pressed={adminsOnly}
            onClick={() => updateSearch({ admins: 'true', page: undefined })}
          >
            <Shield size={14} aria-hidden="true" />
            <span>{lang === 'en' ? 'Staff only' : t('adminsOnly')}</span>
          </button>
        </div>
      </div>

      <AccountDirectory
        adminsOnly={adminsOnly}
        term={term}
        pageNumber={currentPage}
        pageSize={pageSize}
        userId={userId}
        superadmin={superadmin}
        onEntitlements={onEntitlements}
        onAudit={onAudit}
        onResetFilters={resetFilters}
        onPageChange={changePage}
        onPageSizeChange={changePageSize}
      />
    </section>
  );
}

function AccountDirectory({
  adminsOnly,
  term,
  pageNumber,
  pageSize,
  userId,
  superadmin,
  onEntitlements,
  onAudit,
  onResetFilters,
  onPageChange,
  onPageSizeChange,
}: {
  adminsOnly: boolean;
  term: string;
  pageNumber: number;
  pageSize: number;
  userId: string;
  superadmin: boolean;
  onEntitlements?: (userId: string) => void;
  onAudit?: (queryTerm: string) => void;
  onResetFilters: () => void;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}) {
  const { t, lang, localize } = useI18n();
  const page = useNumberedPage<DirectoryUser>(query('/admin/users', {
    admins: adminsOnly ? 'true' : undefined,
    q: term || undefined,
    page: String(pageNumber),
    pageSize: String(pageSize),
  }));
  const items = page.data?.items ?? [];
  const total = page.data?.total ?? 0;
  const totalPages = page.data?.totalPages ?? 1;
  const effectivePage = page.data?.page ?? pageNumber;
  const hasFilters = Boolean(term || adminsOnly);

  return (
    <>
      {page.data && (
        <PaginationBar
          compact
          page={effectivePage}
          pageSize={pageSize}
          total={total}
          totalPages={totalPages}
          itemCount={items.length}
          busy={page.busy}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          onRefresh={page.refresh}
        />
      )}

      {page.error && (
        <div className="banner" role="alert">
          <span>{localize(page.error)}</span>
          <Button variant="outline" size="sm" onClick={page.refresh}>{t('retry')}</Button>
        </div>
      )}

      {page.busy && !page.data && <LedgerSkeleton rows={5} />}

      {items.length > 0 && (
        <ul className="directory-ledger" aria-busy={page.busy}>
          {items.map((user) => (
            <AccountRow
              key={user.id}
              user={user}
              self={user.id === userId}
              superadmin={superadmin}
              onEntitlements={onEntitlements}
              onAudit={onAudit}
              onRemoved={adminsOnly ? page.refresh : undefined}
            />
          ))}
        </ul>
      )}

      {!page.busy && page.data && items.length === 0 && (
        <div className="ledger-empty">
          <p className="font-semibold">{t('noAccounts')}</p>
          {hasFilters && (
            <>
              <p className="muted">
                {lang === 'en'
                  ? 'No accounts match your current search or role filter.'
                  : 'လက်ရှိ ရှာဖွေမှု သို့မဟုတ် စစ်ထုတ်မှုနှင့် ကိုက်ညီသော အကောင့် မတွေ့ပါ။'}
              </p>
              <Button variant="outline" size="sm" onClick={onResetFilters}>
                {lang === 'en' ? 'Reset filters' : 'စစ်ထုတ်မှု အားလုံးရှင်းရန်'}
              </Button>
            </>
          )}
        </div>
      )}

      {page.data && items.length > 0 && (
        <PaginationBar
          page={effectivePage}
          pageSize={pageSize}
          total={total}
          totalPages={totalPages}
          itemCount={items.length}
          busy={page.busy}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      )}
    </>
  );
}

const ROLE_ORDER = ['SUPER_ADMIN', 'QUESTION_EDITOR', 'QUESTION_AUTHOR', 'NOTES_ADMIN'] as const;
const SPECIALIST_ROLES = ['QUESTION_EDITOR', 'QUESTION_AUTHOR', 'NOTES_ADMIN'] as const;

function sortRoles(codes: readonly string[]): string[] {
  const rank = new Map<string, number>(ROLE_ORDER.map((code, index) => [code, index]));
  return [...new Set(codes)].sort((a, b) => (rank.get(a) ?? 99) - (rank.get(b) ?? 99) || a.localeCompare(b));
}

function sameRoles(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((code, index) => code === b[index]);
}

function roleBadgeClass(code: string): string {
  return code === 'SUPER_ADMIN'
    ? 'is-superadmin'
    : code === 'QUESTION_EDITOR'
      ? 'is-question-editor'
      : code === 'QUESTION_AUTHOR'
        ? 'is-question-author'
        : code === 'NOTES_ADMIN'
          ? 'is-notes-admin'
          : 'is-admin';
}

function AccountRow({
  user,
  self,
  superadmin,
  onRemoved,
  onEntitlements,
  onAudit,
}: {
  user: DirectoryUser;
  self: boolean;
  superadmin: boolean;
  onRemoved?: () => void;
  onEntitlements?: (userId: string) => void;
  onAudit?: (queryTerm: string) => void;
}) {
  const { t, lang, formatDate, localize } = useI18n();
  const propRoles = sortRoles(user.roles.map((r) => r.roleCode));
  const propRolesKey = propRoles.join(',');
  const [assignedRoles, setAssignedRoles] = useState<string[]>(propRoles);
  const [draftRoles, setDraftRoles] = useState<string[]>(propRoles);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const next = propRolesKey ? propRolesKey.split(',') : [];
    setAssignedRoles(next);
    if (!drawerOpen) setDraftRoles(next);
  }, [propRolesKey, drawerOpen]);

  const person = personDisplay(user, user.id);
  const lastActive = formatLastActive(user.lastActiveDay, lang);
  const showHandle = person.username && !person.fromEmail && person.primary.toLowerCase() !== person.username.toLowerCase();
  const gradeLabel = user.schoolGrade
    ? [user.schoolGrade, user.subjectCombination].filter(Boolean).join(' · ')
    : null;

  const path = '/admin/users/' + user.id + '/roles';
  const canEdit = !self && superadmin;
  const roleName = (code: string) =>
    code === 'SUPER_ADMIN'
      ? t('superadminRole')
      : code === 'QUESTION_EDITOR'
        ? t('questionEditorRole')
        : code === 'QUESTION_AUTHOR'
          ? t('questionAuthorRole')
          : code === 'NOTES_ADMIN'
            ? t('notesAdminRole')
            : t('adminRole');
  const roleDesc = (code: string) =>
    code === 'SUPER_ADMIN'
      ? t('superadminDesc')
      : code === 'QUESTION_EDITOR'
        ? t('questionEditorDesc')
        : code === 'QUESTION_AUTHOR'
          ? t('questionAuthorDesc')
          : t('notesAdminDesc');

  const avatarClass = assignedRoles.includes('SUPER_ADMIN')
    ? 'is-superadmin'
    : assignedRoles.length > 1
      ? 'is-multi-role'
      : assignedRoles.length === 1
        ? roleBadgeClass(assignedRoles[0]!)
        : 'is-learner';

  const hasChanges = !sameRoles(draftRoles, assignedRoles);
  const draftSummary = draftRoles.length > 0
    ? draftRoles.map(roleName).join(' · ')
    : t('noStaffRolesSelected');

  function toggleSpecialistRole(code: string) {
    setDraftRoles((previous) => {
      const withoutSuper = previous.filter((item) => item !== 'SUPER_ADMIN');
      return sortRoles(
        withoutSuper.includes(code)
          ? withoutSuper.filter((item) => item !== code)
          : [...withoutSuper, code],
      );
    });
  }

  function toggleSuperadmin(checked: boolean) {
    setDraftRoles(checked ? ['SUPER_ADMIN'] : []);
  }

  function toggleDrawer() {
    setError('');
    setDrawerOpen((open) => {
      if (!open) setDraftRoles(assignedRoles);
      return !open;
    });
  }

  async function saveRoles(nextRoles: string[]) {
    setBusy(true);
    setError('');
    try {
      const result = await api<{ roles: UserRow['roles'] }>(path, {
        method: 'PUT',
        body: { roleCodes: nextRoles },
      });
      const saved = sortRoles(result.roles.map((r) => r.roleCode));
      setAssignedRoles(saved);
      setDraftRoles(saved);
      setDrawerOpen(false);
      if (saved.length === 0) onRemoved?.();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="account-row">
      <div className="account-row-main">
        <div className={'account-avatar ' + avatarClass} aria-hidden="true">
          {person.initials}
        </div>

        <div className="account-main">
          <div className="account-title-row">
            <h2 className="account-name">{person.primary || t('noAccountName')}</h2>
            {person.fromEmail && (
              <span className="account-inline-note">
                {lang === 'en' ? 'from email' : 'အီးမေးလ်မှ အမည်'}
              </span>
            )}
            {self && (
              <span className="account-inline-note is-self">
                {lang === 'en' ? 'You' : 'သင်'}
              </span>
            )}
          </div>

          <div className="account-sub">
            {showHandle && <span className="account-handle">@{person.username}</span>}
            {person.email
              ? <span>{person.email}</span>
              : <span className="muted">{t('noAccountEmail')}</span>}
          </div>

          <div className="account-meta">
            {gradeLabel && <span className="account-grade-pill">{gradeLabel}</span>}
            <span>
              {lang === 'en' ? 'Joined ' : 'စတင်သည့်ရက် '}
              <time dateTime={user.createdAt}>{formatDate(user.createdAt)}</time>
            </span>
            {lastActive && (
              <span className={lastActive.today ? 'active-today-pill' : 'account-last-active'}>
                {lastActive.today && <span className="active-dot" aria-hidden="true" />}
                {lastActive.label}
              </span>
            )}
            <CopyIdButton value={user.id} />
          </div>
        </div>

        <div className="account-actions">
          <div className="role-badge-list">
            {assignedRoles.length > 0 ? (
              assignedRoles.map((code) => (
                <span key={code} className={'role-badge ' + roleBadgeClass(code)}>
                  {roleName(code)}
                </span>
              ))
            ) : (
              <span className="role-badge is-learner">{t('learnerRole')}</span>
            )}
          </div>
          <div className="account-action-buttons">
            {superadmin && onEntitlements && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onEntitlements(user.id)}
              >
                <CreditCard size={14} aria-hidden="true" />
                <span>{lang === 'en' ? 'Premium' : 'Premium'}</span>
              </Button>
            )}
            {onAudit && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onAudit(user.email ?? user.id)}
              >
                <History size={14} aria-hidden="true" />
                <span>{lang === 'en' ? 'Audit' : 'မှတ်တမ်း'}</span>
              </Button>
            )}
            {canEdit && (
              <Button
                type="button"
                size="sm"
                variant={drawerOpen ? 'subtle' : 'outline'}
                aria-expanded={drawerOpen}
                onClick={toggleDrawer}
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>{t('manageAccountRole')}</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {canEdit && drawerOpen && (
        <div className="account-role-drawer">
          <form
            className="role-picker-form"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              if (!hasChanges || busy) return;
              const targetRoles = [...draftRoles];
              setDialog({
                title: targetRoles.length > 0 ? t('confirmSaveRolesTitle') : t('confirmRemoveAllRolesTitle'),
                description: targetRoles.length > 0 ? t('confirmSaveRolesDesc') : t('confirmRemoveAllRolesDesc'),
                summary: (person.primary || user.id) + ' — ' + draftSummary,
                confirmLabel: targetRoles.length > 0 ? t('saveRoles') : t('removeAllRoles'),
                tone: targetRoles.length === 0 ? 'destructive' : 'default',
                onConfirm: () => {
                  void saveRoles(targetRoles);
                },
              });
            }}
          >
            <div className="role-picker-section">
              <div className="role-picker-heading">{t('specialistRolesLabel')}</div>
              <p className="role-picker-hint">{t('specialistRolesHint')}</p>
              <div className="role-picker-grid">
                {SPECIALIST_ROLES.map((code) => {
                  const checked = draftRoles.includes(code);
                  return (
                    <label
                      key={code}
                      className={'role-picker-option' + (checked ? ' is-checked' : '')}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={busy}
                        onChange={() => toggleSpecialistRole(code)}
                      />
                      <span className="role-picker-option-copy">
                        <span className="role-picker-option-title">{roleName(code)}</span>
                        <span className="role-picker-option-desc">{roleDesc(code)}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="role-picker-divider" aria-hidden="true" />

            <div className="role-picker-section">
              <div className="role-picker-heading">{t('fullAccessRoleLabel')}</div>
              <p className="role-picker-hint">{t('superadminExclusiveHint')}</p>
              <label
                className={'role-picker-option' + (draftRoles.includes('SUPER_ADMIN') ? ' is-checked' : '')}
              >
                <input
                  type="checkbox"
                  checked={draftRoles.includes('SUPER_ADMIN')}
                  disabled={busy}
                  onChange={(event) => toggleSuperadmin(event.target.checked)}
                />
                <span className="role-picker-option-copy">
                  <span className="role-picker-option-title">{roleName('SUPER_ADMIN')}</span>
                  <span className="role-picker-option-desc">{roleDesc('SUPER_ADMIN')}</span>
                </span>
              </label>
            </div>

            <div className="role-drawer-footer">
              <div className="role-drawer-summary">
                <strong>{t('selectedRolesSummary')}:</strong> {draftSummary}
              </div>
              <div className="role-drawer-actions">
                <Button type="submit" size="sm" disabled={busy || !hasChanges}>
                  <UserCheck size={14} aria-hidden="true" />
                  <span>{t('saveRoles')}</span>
                </Button>
                {assignedRoles.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setDialog({
                        title: t('confirmRemoveAllRolesTitle'),
                        description: t('confirmRemoveAllRolesDesc'),
                        summary: (person.primary || user.id) + ' — ' + t('noStaffRolesSelected'),
                        confirmLabel: t('removeAllRoles'),
                        tone: 'destructive',
                        onConfirm: () => {
                          void saveRoles([]);
                        },
                      });
                    }}
                  >
                    {t('removeAllRoles')}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setDraftRoles(assignedRoles);
                    setDrawerOpen(false);
                    setError('');
                  }}
                >
                  {lang === 'en' ? 'Cancel' : 'မလုပ်တော့ပါ'}
                </Button>
              </div>
            </div>
          </form>
        </div>
      )}

      {error && <p className="error account-row-error" role="alert">{localize(error)}</p>}
      <AdminDialog state={dialog} onClose={() => setDialog(null)} />
    </li>
  );
}

type Audit = {
  id: string;
  actorId: string;
  actor?: PersonSummary | null;
  targetUser?: (PersonSummary & { id: string }) | null;
  action: string;
  entity: string;
  entityId: string;
  data?: Record<string, unknown> | null;
  createdAt: string;
};

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const auditEntities: readonly (readonly [string, string, string])[] = [
  ['', 'All categories', 'အမျိုးအစား အားလုံး'],
  ['user', 'Accounts', 'အကောင့်များ'],
  ['AppTextRevision', 'App text', 'အက်ပ်စာသားများ'],
  ['AppRelease', 'App updates', 'အက်ပ် အပ်ဒိတ်များ'],
  ['StudyNote', 'Subject notes', 'ဘာသာရပ် မှတ်စုများ'],
  ['question', 'Questions', 'မေးခွန်းများ'],
  ['question-import', 'Question imports', 'မေးခွန်းသွင်းမှုများ'],
  ['assignment', 'Explanations', 'ရှင်းလင်းချက် တာဝန်များ'],
  ['subject', 'Subjects', 'ဘာသာရပ်များ'],
  ['topic', 'Topics', 'အခန်းများ'],
  ['grammar_topic', 'Grammar topics', 'Grammar ခေါင်းစဉ်များ'],
  ['grammar_item', 'Grammar items', 'Grammar စာကြောင်းများ'],
  ['asset', 'Images & assets', 'ပုံများနှင့် ဖိုင်များ'],
  ['report', 'Reports', 'တိုင်ကြားချက်များ'],
  ['competition', 'Competitions', 'ပြိုင်ပွဲများ'],
  ['competition-season', 'Competition seasons', 'ပြိုင်ပွဲရာသီများ'],
  ['daily_exam_config', 'Daily Exam config', 'Daily Exam ဆက်တင်'],
  ['daily_exam_occurrence', 'Daily Exam occurrences', 'Daily Exam ကျင်းပမှုများ'],
  ['daily_exam_entry', 'Daily Exam entries', 'Daily Exam ဖြေဆိုမှုများ'],
  ['daily_exam_scheduler', 'Daily Exam scheduler', 'Daily Exam စီစဉ်စနစ်'],
  ['support.ticket', 'Support tickets', 'အကူအညီ တောင်းဆိုချက်များ'],
  ['support.faq', 'Support FAQs', 'အကူအညီ FAQ များ'],
  ['support.ai', 'Support AI', 'အကူအညီ AI'],
];

const auditEntityMap = new Map(auditEntities.map(([code, en, my]) => [code, { en, my }]));

const auditActions: Record<string, { en: string; my: string; tone: Tone }> = {
  'admin.role.grant': { en: 'Granted role', my: 'တာဝန် ခွင့်ပြုခဲ့သည်', tone: 'info' },
  'admin.role.update': { en: 'Updated roles', my: 'တာဝန်များ ပြင်ဆင်ခဲ့သည်', tone: 'info' },
  'admin.role.revoke': { en: 'Revoked role', my: 'တာဝန် ရုပ်သိမ်းခဲ့သည်', tone: 'warning' },
  'app_text.publish': { en: 'Published app text', my: 'အက်ပ်စာသား ထုတ်ပြန်ခဲ့သည်', tone: 'success' },
  'app_text.draft': { en: 'Saved app text draft', my: 'အက်ပ်စာသား မူကြမ်းသိမ်းခဲ့သည်', tone: 'neutral' },
  'app_release.publish': { en: 'Published app update', my: 'အက်ပ် အပ်ဒိတ် ထုတ်ပြန်ခဲ့သည်', tone: 'success' },
  'app_release.clear': { en: 'Paused app update', my: 'အက်ပ် အပ်ဒိတ် ရပ်ဆိုင်းခဲ့သည်', tone: 'warning' },
  'note.published': { en: 'Published note', my: 'မှတ်စု ထုတ်ပြန်ခဲ့သည်', tone: 'success' },
  'note.draft': { en: 'Saved note draft', my: 'မှတ်စု မူကြမ်းသိမ်းခဲ့သည်', tone: 'neutral' },
  'note.archived': { en: 'Archived note', my: 'မှတ်စု သိမ်းဆည်းခဲ့သည်', tone: 'warning' },
  'question.create': { en: 'Created question', my: 'မေးခွန်း ဖန်တီးခဲ့သည်', tone: 'info' },
  'question.publish': { en: 'Published question', my: 'မေးခွန်း ထုတ်ဝေခဲ့သည်', tone: 'success' },
  'question.approve': { en: 'Approved question', my: 'မေးခွန်း အတည်ပြုခဲ့သည်', tone: 'success' },
  'question.submit': { en: 'Submitted question', my: 'မေးခွန်း စစ်ဆေးရန်ပို့ခဲ့သည်', tone: 'info' },
  'question.archive': { en: 'Archived question', my: 'မေးခွန်း သိမ်းဆည်းခဲ့သည်', tone: 'warning' },
  'question.import.github': { en: 'Imported questions from GitHub', my: 'GitHub မှ မေးခွန်းသွင်းခဲ့သည်', tone: 'info' },
  'report.resolved': { en: 'Resolved report', my: 'တိုင်ကြားချက် ဖြေရှင်းခဲ့သည်', tone: 'success' },
  'report.dismissed': { en: 'Dismissed report', my: 'တိုင်ကြားချက် ပယ်ချခဲ့သည်', tone: 'neutral' },
  'support.ticket.update': { en: 'Updated support ticket', my: 'အကူအညီ တောင်းဆိုချက် ပြင်ခဲ့သည်', tone: 'info' },
  'support.faq.create': { en: 'Created FAQ', my: 'FAQ အသစ်ဖန်တီးခဲ့သည်', tone: 'info' },
  'support.faq.change': { en: 'Updated FAQ', my: 'FAQ ပြင်ဆင်ခဲ့သည်', tone: 'info' },
  'support.ai.settings': { en: 'Updated Support AI settings', my: 'Support AI ဆက်တင် ပြင်ခဲ့သည်', tone: 'warning' },
  'daily_exam.config.update': { en: 'Updated Daily Exam config', my: 'Daily Exam ဆက်တင် ပြင်ခဲ့သည်', tone: 'warning' },
  'daily_exam.occurrence.retry': { en: 'Retried Daily Exam', my: 'Daily Exam ပြန်လည်စတင်ခဲ့သည်', tone: 'info' },
  'daily_exam.occurrence.cancel': { en: 'Cancelled Daily Exam', my: 'Daily Exam ပယ်ဖျက်ခဲ့သည်', tone: 'danger' },
  'daily_exam.entry.invalidate': { en: 'Invalidated Daily Exam entry', my: 'Daily Exam ဖြေဆိုမှု ပယ်ဖျက်ခဲ့သည်', tone: 'danger' },
  'daily_exam.scheduler.run': { en: 'Ran Daily Exam scheduler', my: 'Daily Exam စီစဉ်စနစ် လည်ပတ်ခဲ့သည်', tone: 'neutral' },
  COMPETITION_CREATE: { en: 'Created competition', my: 'ပြိုင်ပွဲ ဖန်တီးခဲ့သည်', tone: 'info' },
  COMPETITION_EDIT: { en: 'Updated competition', my: 'ပြိုင်ပွဲ ပြင်ဆင်ခဲ့သည်', tone: 'info' },
  COMPETITION_PUBLISH: { en: 'Published competition', my: 'ပြိုင်ပွဲ ထုတ်ပြန်ခဲ့သည်', tone: 'success' },
  COMPETITION_CANCEL: { en: 'Cancelled competition', my: 'ပြိုင်ပွဲ ပယ်ဖျက်ခဲ့သည်', tone: 'danger' },
  COMPETITION_INVALIDATE: { en: 'Invalidated competition entry', my: 'ပြိုင်ပွဲဖြေဆိုမှု ပယ်ဖျက်ခဲ့သည်', tone: 'danger' },
};

function describeAction(action: string, lang: 'en' | 'my'): { label: string; tone: Tone } {
  const known = auditActions[action];
  if (known) return { label: known[lang], tone: known.tone };
  const lowered = action.toLowerCase();
  const tone: Tone = lowered.includes('delete') || lowered.includes('cancel') || lowered.includes('invalidate')
    ? 'danger'
    : lowered.includes('revoke') || lowered.includes('archive') || lowered.includes('clear')
      ? 'warning'
      : lowered.includes('publish') || lowered.includes('approve') || lowered.includes('resolve')
        ? 'success'
        : lowered.includes('create') || lowered.includes('grant') || lowered.includes('import')
          ? 'info'
          : 'neutral';
  const readable = action.replace(/[._]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return { label: readable, tone };
}

function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (Array.isArray(value)) {
    if (value.length === 0) return '—';
    const joined = value.map((item) => (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean' ? String(item) : JSON.stringify(item))).join(', ');
    return joined.length > 80 ? joined.slice(0, 80) + '…' : joined;
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value.length > 80 ? value.slice(0, 80) + '…' : value;
  try {
    const serialized = JSON.stringify(value);
    return serialized.length > 80 ? serialized.slice(0, 80) + '…' : serialized;
  } catch {
    return '[object]';
  }
}

export function AuditLog({
  search,
  updateSearch,
  onAccount,
}: QueueLocation & {
  onAccount?: (queryTerm: string) => void;
}) {
  const { t, lang, localize, formatDate: displayDate } = useI18n();
  const sectionRef = useRef<HTMLElement>(null);
  const entity = search.get('entity') ?? '';
  const term = search.get('q')?.trim() ?? '';
  const currentPage = parsePositiveInt(search.get('page'), 1);
  const pageSize = normalizePageSize(search.get('pageSize'));
  const [draft, setDraft] = useState(term);

  useEffect(() => {
    setDraft(term);
  }, [term]);

  const page = useNumberedPage<Audit>(query('/admin/audit-logs', {
    entity: entity || undefined,
    q: term || undefined,
    page: String(currentPage),
    pageSize: String(pageSize),
  }));

  const items = page.data?.items ?? [];
  const total = page.data?.total ?? 0;
  const totalPages = page.data?.totalPages ?? 1;
  const effectivePage = page.data?.page ?? currentPage;
  const hasFilters = Boolean(entity || term);

  function changePage(nextPage: number) {
    updateSearch({ page: nextPage <= 1 ? undefined : String(nextPage) });
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function changePageSize(nextSize: number) {
    updateSearch({ pageSize: nextSize === 20 ? undefined : String(nextSize), page: undefined });
  }

  function resetFilters() {
    setDraft('');
    updateSearch({ entity: undefined, q: undefined, page: undefined });
  }

  return (
    <section className="stack" ref={sectionRef}>
      <div className="directory-toolbar">
        <form
          className="directory-search-form"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            updateSearch({ q: draft.trim() || undefined, page: undefined });
          }}
        >
          <div className="directory-search-field">
            <Search size={16} className="directory-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={draft}
              maxLength={120}
              aria-label={t('searchAudit')}
              placeholder={t('searchAudit')}
              onChange={(event) => setDraft(event.target.value)}
            />
            {draft && (
              <button
                type="button"
                className="directory-search-clear"
                aria-label={t('clearAuditSearch')}
                onClick={() => {
                  setDraft('');
                  if (term) updateSearch({ q: undefined, page: undefined });
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          <Button type="submit">{t('searchAccountsButton')}</Button>
        </form>

        <div className="audit-category-wrap">
          <select
            aria-label={lang === 'en' ? 'Category' : 'အမျိုးအစား'}
            value={entity}
            onChange={(event) => updateSearch({ entity: event.target.value || undefined, page: undefined })}
          >
            {auditEntities.map(([value, en, my]) => (
              <option key={value || 'all'} value={value}>{lang === 'en' ? en : my}</option>
            ))}
          </select>
        </div>
      </div>

      {page.data && (
        <PaginationBar
          compact
          page={effectivePage}
          pageSize={pageSize}
          total={total}
          totalPages={totalPages}
          itemCount={items.length}
          busy={page.busy}
          onPageChange={changePage}
          onPageSizeChange={changePageSize}
          onRefresh={page.refresh}
        />
      )}

      {page.error && (
        <div className="banner" role="alert">
          <span>{localize(page.error)}</span>
          <Button variant="outline" size="sm" onClick={page.refresh}>{t('retry')}</Button>
        </div>
      )}

      {page.busy && !page.data && <LedgerSkeleton rows={5} />}

      {items.length > 0 && (
        <ol className="audit-ledger" aria-busy={page.busy}>
          {items.map((entry) => {
            const actionInfo = describeAction(entry.action, lang);
            const actor = personDisplay(entry.actor, entry.actorId);
            const entityLabel = auditEntityMap.get(entry.entity)?.[lang] ?? entry.entity;
            const target = entry.entity === 'user' && entry.targetUser
              ? personDisplay(entry.targetUser, entry.entityId)
              : null;
            const detailEntries = entry.data && typeof entry.data === 'object' && !Array.isArray(entry.data)
              ? Object.entries(entry.data).filter(([, value]) => value !== undefined && value !== '')
              : [];

            return (
              <li key={entry.id} className="audit-row">
                <div className="audit-head">
                  <div className="audit-action-group">
                    <span className={'audit-tone-dot is-' + actionInfo.tone} aria-hidden="true" />
                    <strong className="audit-action-label">{actionInfo.label}</strong>
                    <code className="audit-action-code">{entry.action}</code>
                  </div>
                  <time className="audit-time" dateTime={entry.createdAt}>
                    {displayDate(entry.createdAt)}
                  </time>
                </div>

                <div className="audit-actors">
                  {onAccount ? (
                    <button
                      type="button"
                      className="audit-person-btn"
                      onClick={() => onAccount(actor.email ?? entry.actorId)}
                    >
                      <span className="audit-person-avatar" aria-hidden="true">{actor.initials}</span>
                      <span className="audit-person-name">{actor.primary}</span>
                      {actor.email && !actor.fromEmail && (
                        <span className="audit-person-email">{actor.email}</span>
                      )}
                    </button>
                  ) : (
                    <span className="audit-person-static">
                      <span className="audit-person-avatar" aria-hidden="true">{actor.initials}</span>
                      <span className="audit-person-name">{actor.primary}</span>
                      {actor.email && !actor.fromEmail && (
                        <span className="audit-person-email">{actor.email}</span>
                      )}
                    </span>
                  )}

                  <ArrowRight size={13} className="audit-arrow" aria-hidden="true" />

                  {target ? (
                    <span className="audit-target-group">
                      {onAccount ? (
                        <button
                          type="button"
                          className="audit-person-btn is-target"
                          onClick={() => onAccount(entry.targetUser?.email ?? entry.entityId)}
                        >
                          <span className="audit-person-avatar is-target" aria-hidden="true">{target.initials}</span>
                          <span className="audit-person-name">{target.primary}</span>
                          {target.email && !target.fromEmail && (
                            <span className="audit-person-email">{target.email}</span>
                          )}
                        </button>
                      ) : (
                        <span className="audit-person-static">
                          <span className="audit-person-avatar is-target" aria-hidden="true">{target.initials}</span>
                          <span className="audit-person-name">{target.primary}</span>
                          {target.email && !target.fromEmail && (
                            <span className="audit-person-email">{target.email}</span>
                          )}
                        </span>
                      )}
                      <CopyIdButton value={entry.entityId} />
                    </span>
                  ) : (
                    <span className="audit-target-group">
                      <span className="audit-entity-badge">{entityLabel}</span>
                      <CopyIdButton value={entry.entityId} />
                    </span>
                  )}
                </div>

                {detailEntries.length > 0 && (
                  <div className="audit-details">
                    {detailEntries.map(([key, value]) => (
                      <span key={key} className="audit-detail-chip">
                        <span className="audit-detail-key">{key}</span>
                        <span className="audit-detail-val">{formatDetailValue(value)}</span>
                      </span>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {!page.busy && page.data && items.length === 0 && (
        <div className="ledger-empty">
          <p className="font-semibold">{t('noRecords')}</p>
          {hasFilters && (
            <>
              <p className="muted">
                {lang === 'en'
                  ? 'No audit entries match your current category or search filter.'
                  : 'လက်ရှိ အမျိုးအစား သို့မဟုတ် ရှာဖွေမှုနှင့် ကိုက်ညီသော မှတ်တမ်း မတွေ့ပါ။'}
              </p>
              <Button variant="outline" size="sm" onClick={resetFilters}>
                {lang === 'en' ? 'Reset filters' : 'စစ်ထုတ်မှု အားလုံးရှင်းရန်'}
              </Button>
            </>
          )}
        </div>
      )}

      {page.data && items.length > 0 && (
        <PaginationBar
          page={effectivePage}
          pageSize={pageSize}
          total={total}
          totalPages={totalPages}
          itemCount={items.length}
          busy={page.busy}
          onPageChange={changePage}
          onPageSizeChange={changePageSize}
        />
      )}
    </section>
  );
}
