import { AlertTriangle, CalendarPlus, ChevronRight, Clock, CreditCard, FileText, LifeBuoy, ListTodo, Upload } from 'lucide-react';
import type { Dashboard } from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';
import { SalesTotalsList, salesCopy, type SalesTotals } from './PaymentSales';

export function AdminOverview({
  dashboard,
  opening,
  onReview,
  onPublish,
  onQuestion,
  onExplanations,
  onReports,
  onPayments,
  sales,
  salesFailed,
  onSales,
  onSupport,
  onAccounts,
  onDailyExamAutomation,
}: {
  dashboard: Dashboard;
  opening: boolean;
  onReview?: () => void;
  onPublish?: () => void;
  onQuestion?: (id: string) => void;
  onExplanations?: () => void;
  onReports?: () => void;
  onPayments?: () => void;
  sales?: SalesTotals;
  salesFailed: boolean;
  onSales?: () => void;
  onSupport?: () => void;
  onAccounts?: () => void;
  onDailyExamAutomation?: () => void;
}) {
  const { t, lang, statusText, formatDate, localize } = useI18n();
  const number = new Intl.NumberFormat(lang === 'my' ? 'my-MM' : 'en-US');
  const queues = [
    ...(dashboard.pendingPayments != null && onPayments ? [{
      key: 'payments',
      label: lang === 'en' ? 'Pending payment reviews' : 'စစ်ဆေးရန်ကျန် ငွေပေးချေမှုများ',
      icon: CreditCard,
      count: dashboard.pendingPayments,
      open: onPayments,
    }] : []),
    ...(dashboard.openTickets != null && onSupport ? [{
      key: 'support',
      label: lang === 'en' ? 'Open support tickets' : 'ဖွင့်ထားသော အကူအညီ တောင်းဆိုမှုများ',
      icon: LifeBuoy,
      count: dashboard.openTickets,
      open: onSupport,
    }] : []),
    ...(dashboard.unavailableDailyExams ? [{
      key: 'daily-exam-alert',
      label: lang === 'en' ? 'Daily Exam grades unavailable today' : 'ယနေ့ မေးခွန်းမပြည့်စုံသော နေ့စဉ်စာမေးပွဲ အတန်းများ',
      icon: AlertTriangle,
      count: dashboard.unavailableDailyExams,
      open: onDailyExamAutomation,
    }] : []),
    { key: 'review', label: t('metricReviewAction'), icon: Clock, count: dashboard.awaitingReview, open: onReview },
    ...(dashboard.approved ? [{ key: 'publish', label: t('readyToPublish'), icon: Upload, count: dashboard.approved, open: onPublish }] : []),
    ...(dashboard.assigned.explanations > 0 ? [{ key: 'explain', label: t('taskExplanations'), icon: FileText, count: dashboard.assigned.explanations, open: onExplanations }] : []),
    { key: 'report', label: t('taskReports'), icon: AlertTriangle, count: dashboard.assigned.reports, open: onReports },
  ].filter(queue => queue.open);
  const summary = dashboard.accountActivity;
  const activityDate = summary && new Intl.DateTimeFormat(lang === 'my' ? 'my-MM' : 'en-US',
    { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(summary.day + 'T00:00:00Z'));

  return (
    <div className="overview">
      {onDailyExamAutomation && <div className="actions">
        <Button onClick={onDailyExamAutomation}><CalendarPlus size={18} aria-hidden="true" />
          {localize('နေ့စဉ် စာမေးပွဲ အလိုအလျောက် စနစ်')}</Button>
      </div>}
      {queues.length > 0 && (
        <section className="overview-panel overview-work" aria-labelledby="task-heading">
          <h2 id="task-heading"><ListTodo size={18} aria-hidden="true" />{t('myTasks')}</h2>
          <ul className="task-list">
            {queues.map(({ key, label, icon: Icon, count, open }) => (
              <li key={key}>
                <button type="button" className="task-row" disabled={opening} onClick={open}>
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                  {count !== undefined && <strong>{number.format(count)}</strong>}
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {dashboard.openReports !== null && <p className="open-reports">
            <span className="muted">{t('totalOpenReports')}</span><strong>{number.format(dashboard.openReports)}</strong>
          </p>}
        </section>
      )}

      <div className="overview-columns">
        {onQuestion && <section className="overview-panel" aria-labelledby="recent-heading">
          <h2 id="recent-heading">{t('recentQuestions')}</h2>
          {dashboard.recent.length === 0 ? (
            <p className="overview-empty muted">{t('noRecentQuestions')}</p>
          ) : (
            <ul className="activity-list">
              {dashboard.recent.map((entry) => (
                <li key={entry.questionId}>
                  <button type="button" className="activity-row" disabled={opening}
                    onClick={() => onQuestion(entry.questionId)}>
                    <span className="min-w-0">
                      <span className="row-prompt">{entry.prompt}</span>
                      <time dateTime={entry.updatedAt}>{formatDate(entry.updatedAt)}</time>
                    </span>
                    <span className={'status ' + entry.status}>{statusText[entry.status]}</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>}

        {(onQuestion || summary || onSales) && <div className="stack overview-summary">
          {onSales && <section className="overview-panel" aria-labelledby="dashboard-sales-heading">
            <div className="account-activity-header">
              <h2 id="dashboard-sales-heading">{salesCopy[lang].monthSummary}</h2>
              <Button variant="ghost" size="sm" onClick={onSales}>{salesCopy[lang].title}</Button>
            </div>
            {sales ? <SalesTotalsList totals={sales} /> : <p className="overview-empty muted" role="status">
              {salesFailed ? salesCopy[lang].failure : salesCopy[lang].loading}
            </p>}
          </section>}
          {onQuestion && <section className="overview-panel" aria-labelledby="content-totals-heading">
            <h2 id="content-totals-heading">{t('contentTotals')}</h2>
            <dl className="overview-totals">
              <div><dt>{t('metricDrafts')}</dt><dd>{number.format(dashboard.drafts)}</dd></div>
              <div><dt>{t('metricPublished')}</dt><dd>{number.format(dashboard.published)}</dd></div>
            </dl>
          </section>}
          {summary && <section className="overview-panel" aria-labelledby="account-activity-heading">
            <div className="account-activity-header">
              <h2 id="account-activity-heading">{t('accountActivity')}</h2>
              {onAccounts && <Button variant="ghost" size="sm" onClick={onAccounts}>{t('viewAccounts')}</Button>}
            </div>
            <dl className="overview-totals">
              <div><dt>{t('totalAccounts')}</dt><dd>{number.format(summary.totalUsers)}</dd></div>
              <div><dt>{t('totalAdmins')}</dt><dd>{number.format(summary.totalAdmins)}</dd></div>
              <div><dt>{t('onlineToday')}</dt><dd>{number.format(summary.dailyOnlineUsers)}</dd></div>
            </dl>
            {activityDate && <p className="account-activity-note muted">{t('onlineTodayDetail', { date: activityDate })}</p>}
          </section>}
        </div>}
      </div>
    </div>
  );
}
