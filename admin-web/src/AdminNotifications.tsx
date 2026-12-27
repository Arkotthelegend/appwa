import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  ChevronRight,
  Clock,
  CreditCard,
  LifeBuoy,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import type { Dashboard } from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

const BROWSER_ALERTS_KEY = 'reed_admin_browser_alerts';

type NotificationItem = {
  key: string;
  label: string;
  count: number;
  urgent: boolean;
  icon: typeof LifeBuoy;
  open: () => void;
};

type ArrivalToast = {
  id: number;
  key: 'support' | 'reports' | 'payments';
  title: string;
  delta: number;
  open: () => void;
};

function readAlertsPreference(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted' &&
      window.localStorage.getItem(BROWSER_ALERTS_KEY) === 'on'
    );
  } catch {
    return false;
  }
}

export function AdminNotificationCenter({
  dashboard,
  loadedAt,
  onRefresh,
  onSupport,
  onReports,
  onPayments,
  onReview,
  onPublish,
  onDailyExamAutomation,
}: {
  dashboard?: Dashboard;
  loadedAt?: number;
  onRefresh: () => void;
  onSupport?: () => void;
  onReports?: () => void;
  onPayments?: () => void;
  onReview?: () => void;
  onPublish?: () => void;
  onDailyExamAutomation?: () => void;
}) {
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [browserAlerts, setBrowserAlerts] = useState<boolean>(readAlertsPreference);
  const [toast, setToast] = useState<ArrivalToast>();
  const [refreshing, setRefreshing] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const previousCounts = useRef<{
    openTickets?: number | null;
    openReports?: number | null;
    pendingPayments?: number | null;
  }>(undefined);
  const toastTimer = useRef<number>(undefined);

  const t = (en: string, my: string) => (lang === 'en' ? en : my);
  const number = useMemo(() => new Intl.NumberFormat(lang === 'my' ? 'my-MM' : 'en-US'), [lang]);

  const items = useMemo<NotificationItem[]>(() => {
    if (!dashboard) return [];
    const list: NotificationItem[] = [];
    if (dashboard.openTickets != null && onSupport) {
      list.push({
        key: 'support',
        label: t('Open support tickets', 'ဖွင့်ထားသော အကူအညီ တောင်းဆိုမှုများ'),
        count: dashboard.openTickets,
        urgent: true,
        icon: LifeBuoy,
        open: onSupport,
      });
    }
    if (dashboard.openReports != null && onReports) {
      list.push({
        key: 'reports',
        label: t('Open question reports', 'စစ်ဆေးရန်ကျန် မေးခွန်းတိုင်ကြားချက်များ'),
        count: dashboard.openReports,
        urgent: true,
        icon: AlertTriangle,
        open: onReports,
      });
    }
    if (dashboard.pendingPayments != null && onPayments) {
      list.push({
        key: 'payments',
        label: t('Pending payment reviews', 'စစ်ဆေးရန်ကျန် ငွေပေးချေမှုများ'),
        count: dashboard.pendingPayments,
        urgent: true,
        icon: CreditCard,
        open: onPayments,
      });
    }
    if (dashboard.unavailableDailyExams && onDailyExamAutomation) {
      list.push({
        key: 'daily-exam',
        label: t('Daily Exam alerts today', 'ယနေ့ နေ့စဉ်စာမေးပွဲ သတိပေးချက်'),
        count: dashboard.unavailableDailyExams,
        urgent: true,
        icon: AlertTriangle,
        open: onDailyExamAutomation,
      });
    }
    if (onReview && dashboard.awaitingReview > 0) {
      list.push({
        key: 'review',
        label: t('Questions awaiting review', 'စစ်ဆေးရန်ကျန် မေးခွန်းများ'),
        count: dashboard.awaitingReview,
        urgent: false,
        icon: Clock,
        open: onReview,
      });
    }
    if (onPublish && (dashboard.approved ?? 0) > 0) {
      list.push({
        key: 'publish',
        label: t('Questions ready to publish', 'ထုတ်ပြန်ရန် အသင့်ရှိ မေးခွန်းများ'),
        count: dashboard.approved ?? 0,
        urgent: false,
        icon: Upload,
        open: onPublish,
      });
    }
    return list;
  }, [dashboard, lang, onDailyExamAutomation, onPayments, onPublish, onReports, onReview, onSupport]);

  const urgentCount = items.reduce((sum, item) => sum + (item.urgent ? item.count : 0), 0);

  // Detect newly arrived operational items on subsequent polls.
  useEffect(() => {
    if (!dashboard) return;
    const prev = previousCounts.current;
    previousCounts.current = {
      openTickets: dashboard.openTickets,
      openReports: dashboard.openReports,
      pendingPayments: dashboard.pendingPayments,
    };
    if (!prev) return;

    const arrivals: Omit<ArrivalToast, 'id'>[] = [];
    if (
      dashboard.openTickets != null &&
      prev.openTickets != null &&
      dashboard.openTickets > prev.openTickets &&
      onSupport
    ) {
      const delta = dashboard.openTickets - prev.openTickets;
      arrivals.push({
        key: 'support',
        delta,
        title: t(`New support ticket (+${delta})`, `အကူအညီတောင်းဆိုချက် အသစ် (+${delta})`),
        open: onSupport,
      });
    }
    if (
      dashboard.openReports != null &&
      prev.openReports != null &&
      dashboard.openReports > prev.openReports &&
      onReports
    ) {
      const delta = dashboard.openReports - prev.openReports;
      arrivals.push({
        key: 'reports',
        delta,
        title: t(`New question report (+${delta})`, `မေးခွန်းတိုင်ကြားချက် အသစ် (+${delta})`),
        open: onReports,
      });
    }
    if (
      dashboard.pendingPayments != null &&
      prev.pendingPayments != null &&
      dashboard.pendingPayments > prev.pendingPayments &&
      onPayments
    ) {
      const delta = dashboard.pendingPayments - prev.pendingPayments;
      arrivals.push({
        key: 'payments',
        delta,
        title: t(`New payment review (+${delta})`, `ငွေပေးချေမှု စစ်ဆေးရန် အသစ် (+${delta})`),
        open: onPayments,
      });
    }

    const latest = arrivals[0];
    if (!latest) return;

    const id = Date.now();
    setToast({ ...latest, id });
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast((current) => (current?.id === id ? undefined : current));
    }, 10_000);

    if (browserAlerts && typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
      try {
        const note = new window.Notification('Reed Admin', {
          body: latest.title,
          tag: 'reed-admin-' + latest.key,
        });
        note.onclick = () => {
          window.focus();
          latest.open();
          note.close();
        };
      } catch {
        // Ignore browser notification errors in restricted contexts.
      }
    }
  }, [browserAlerts, dashboard, lang, onPayments, onReports, onSupport]);

  useEffect(() => () => {
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function toggleBrowserAlerts() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (browserAlerts) {
      setBrowserAlerts(false);
      try {
        window.localStorage.setItem(BROWSER_ALERTS_KEY, 'off');
      } catch {
        // ignore
      }
      return;
    }
    const permission =
      window.Notification.permission === 'granted'
        ? 'granted'
        : await window.Notification.requestPermission();
    const enabled = permission === 'granted';
    setBrowserAlerts(enabled);
    try {
      window.localStorage.setItem(BROWSER_ALERTS_KEY, enabled ? 'on' : 'off');
    } catch {
      // ignore
    }
  }

  function handleRefresh() {
    setRefreshing(true);
    onRefresh();
    window.setTimeout(() => setRefreshing(false), 600);
  }

  const supportsBrowserAlerts = typeof window !== 'undefined' && 'Notification' in window;
  const bellLabel =
    urgentCount > 0
      ? t(`Notifications (${urgentCount} open)`, `အသိပေးချက်များ (${urgentCount} ခု)`)
      : t('Notifications', 'အသိပေးချက်များ');
  const updatedText = loadedAt
    ? new Intl.DateTimeFormat(lang === 'my' ? 'my-MM' : 'en-US', { timeStyle: 'short' }).format(new Date(loadedAt))
    : undefined;

  return (
    <>
      <div className="admin-noti-wrap" ref={wrapRef}>
        <button
          type="button"
          className="admin-noti-trigger"
          aria-label={bellLabel}
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => setOpen((prev) => !prev)}
        >
          {urgentCount > 0 ? <BellRing size={17} aria-hidden="true" /> : <Bell size={17} aria-hidden="true" />}
          {urgentCount > 0 && (
            <span className="admin-noti-badge" aria-hidden="true">
              {urgentCount > 99 ? '99+' : urgentCount}
            </span>
          )}
        </button>

        {open && (
          <div className="admin-noti-popover" role="menu" aria-label={t('Admin notifications', 'အက်ဒမင် အသိပေးချက်များ')}>
            <div className="admin-noti-head">
              <div>
                <strong>{t('Notifications', 'အသိပေးချက်များ')}</strong>
                {updatedText && (
                  <span className="muted text-xs block">
                    {t(`Updated ${updatedText}`, `${updatedText} တွင် စစ်ထားသည်`)}
                  </span>
                )}
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={handleRefresh} disabled={refreshing}>
                <RefreshCw size={14} className={refreshing ? 'animate-spin' : undefined} aria-hidden="true" />
                <span>{t('Refresh', 'ပြန်စစ်')}</span>
              </Button>
            </div>

            {!dashboard ? (
              <p className="admin-noti-empty muted">{t('Loading queues…', 'စာရင်းများ ဖတ်နေပါသည်…')}</p>
            ) : items.length === 0 ? (
              <p className="admin-noti-empty muted">{t('No pending notifications.', 'လက်ရှိ အသိပေးချက် မရှိပါ။')}</p>
            ) : (
              <ul className="admin-noti-list">
                {items.map(({ key, label, count, urgent, icon: Icon, open: openQueue }) => (
                  <li key={key}>
                    <button
                      type="button"
                      className="admin-noti-item"
                      role="menuitem"
                      onClick={() => {
                        setOpen(false);
                        openQueue();
                      }}
                    >
                      <span className={`admin-noti-item-icon ${urgent && count > 0 ? 'is-urgent' : ''}`}>
                        <Icon size={15} aria-hidden="true" />
                      </span>
                      <span className="admin-noti-item-label">{label}</span>
                      <span className={`admin-noti-count ${urgent && count > 0 ? 'is-urgent' : ''}`}>
                        {number.format(count)}
                      </span>
                      <ChevronRight size={14} aria-hidden="true" className="muted" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {supportsBrowserAlerts && (
              <div className="admin-noti-foot">
                <label className="admin-noti-toggle">
                  <input type="checkbox" checked={browserAlerts} onChange={() => void toggleBrowserAlerts()} />
                  <span>{t('Browser desktop alerts', 'Browser အသိပေးချက် ဖွင့်ရန်')}</span>
                </label>
              </div>
            )}
          </div>
        )}
      </div>

      {toast && (
        <div className="admin-noti-toast" role="status" aria-live="polite">
          <BellRing size={17} aria-hidden="true" className="admin-noti-toast-icon" />
          <span className="admin-noti-toast-text">{toast.title}</span>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              const target = toast.open;
              setToast(undefined);
              target();
            }}
          >
            {t('Open', 'ဖွင့်ရန်')}
          </Button>
          <button
            type="button"
            className="admin-noti-toast-close"
            aria-label={t('Dismiss notification', 'အသိပေးချက် ပိတ်ရန်')}
            onClick={() => setToast(undefined)}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
