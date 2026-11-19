import { useId } from 'react';
import {
  CheckCircle2,
  FileEdit,
  Clock,
  ChevronRight,
  ListTodo,
  History,
  FileText,
  AlertTriangle,
  FolderOpen
} from 'lucide-react';
import type { Dashboard } from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

function TaskRow({
  icon: Icon,
  label,
  count,
  disabled,
  onOpen,
}: {
  icon: typeof FileText;
  label: string;
  count: number;
  disabled: boolean;
  onOpen: () => void;
}) {
  const countId = useId();
  return (
    <li>
      <button type="button" className="task-row group" aria-label={label} aria-describedby={countId} disabled={disabled} onClick={onOpen}>
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
            <Icon className="w-4 h-4" />
          </div>
          <span>{label}</span>
        </div>
        <div className="flex items-center gap-2">
          <strong id={countId}>{count}</strong>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition-colors" />
        </div>
      </button>
    </li>
  );
}

export function AdminOverview({
  dashboard,
  opening,
  onReview,
  onQuestion,
  onExplanations,
  onReports,
  onAccounts,
}: {
  dashboard: Dashboard;
  opening: boolean;
  onReview?: () => void;
  onQuestion?: (id: string) => void;
  onExplanations?: () => void;
  onReports?: () => void;
  onAccounts?: () => void;
}) {
  const { t, statusText, formatDate } = useI18n();

  return (
    <div className="overview">
      {(onReview || onExplanations || onReports) && (
        <section className="overview-panel overview-work" aria-labelledby="task-heading">
          <h2 id="task-heading"><ListTodo size={18} aria-hidden="true" />{t('myTasks')}</h2>
          <ul className="task-list">
            {onReview && <TaskRow icon={Clock} label={t('metricReviewAction')} count={dashboard.awaitingReview}
              disabled={opening} onOpen={onReview} />}
            {onExplanations && <TaskRow icon={FileText} label={t('taskExplanations')} count={dashboard.assigned.explanations}
              disabled={opening} onOpen={onExplanations} />}
            {onReports && <TaskRow icon={AlertTriangle} label={t('taskReports')} count={dashboard.assigned.reports}
              disabled={opening} onOpen={onReports} />}
          </ul>
          {dashboard.openReports !== null && <p className="open-reports">
            <span className="muted">{t('totalOpenReports')}</span><strong>{dashboard.openReports}</strong>
          </p>}
        </section>
      )}
      {dashboard.accountActivity && <AccountActivity summary={dashboard.accountActivity} onAccounts={onAccounts} />}
      <div className="overview-metrics-grid">
        {/* Published Metric */}
        <div className="metric-card">
          <div className="metric-card-header">
            <h3 className="metric-card-title">{t('metricPublished')}</h3>
            <div className="metric-card-icon emerald">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <p className="metric-card-value">{dashboard.published}</p>
          <div className="metric-card-footer">
            <span>{t('metricPublishedSub')}</span>
          </div>
        </div>

        {/* Drafts Metric */}
        <div className="metric-card">
          <div className="metric-card-header">
            <h3 className="metric-card-title">{t('metricDrafts')}</h3>
            <div className="metric-card-icon blue">
              <FileEdit className="w-5 h-5" />
            </div>
          </div>
          <p className="metric-card-value">{dashboard.drafts}</p>
          <div className="metric-card-footer">
            <span>{t('metricDraftsSub')}</span>
          </div>
        </div>

        {/* Awaiting Review Metric */}
        <div className={`metric-card ${dashboard.awaitingReview > 0 ? 'metric-review-card' : ''}`}>
          <div className="metric-card-header">
            <h3 className="metric-card-title">{t('metricReview')}</h3>
            <div className="metric-card-icon amber">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <p className="metric-card-value">{dashboard.awaitingReview}</p>
          <div className="metric-card-footer">
            <span>{t('metricReviewSub')}</span>
          </div>
        </div>
      </div>

      {onQuestion && (
        <div className="overview-columns">
          {/* Recent Questions Panel */}
          {onQuestion && (
            <section className="overview-panel" aria-labelledby="recent-heading">
              <h2 id="recent-heading">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" />
                  <span>{t('recentQuestions')}</span>
                </div>
              </h2>
              {dashboard.recent.length === 0 ? (
                <div className="overview-empty text-center py-10">
                  <FolderOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="muted">{t('noRecentQuestions')}</p>
                </div>
              ) : (
                <ul className="activity-list">
                  {dashboard.recent.map((entry) => (
                    <li key={entry.questionId}>
                      <button
                        type="button"
                        className="activity-row group"
                        disabled={opening}
                        onClick={() => onQuestion(entry.questionId)}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="row-prompt group-hover:text-blue-600 transition-colors">
                            {entry.prompt}
                          </p>
                          <time className="muted" dateTime={entry.updatedAt}>
                            {formatDate(entry.updatedAt)}
                          </time>
                        </div>
                        <span className={'status ' + entry.status}>
                          {statusText[entry.status] || entry.status}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-600 transition-colors" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}


        </div>
      )}
    </div>
  );
}

function AccountActivity({ summary, onAccounts }: {
  summary: NonNullable<Dashboard['accountActivity']>;
  onAccounts?: () => void;
}) {
  const { t, lang } = useI18n();
  const locale = lang === 'my' ? 'my-MM' : 'en-US';
  const number = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(summary.day + 'T00:00:00Z'));
  return <section className="overview-panel" aria-labelledby="account-activity-heading">
    <div className="account-activity-header">
      <h2 id="account-activity-heading">{t('accountActivity')}</h2>
      {onAccounts && <Button variant="outline" size="sm" onClick={onAccounts}>{t('viewAccounts')}</Button>}
    </div>
    <dl className="account-activity-stats">
      <div><dt>{t('totalAccounts')}</dt><dd>{number.format(summary.totalUsers)}</dd></div>
      <div><dt>{t('totalAdmins')}</dt><dd>{number.format(summary.totalAdmins)}</dd></div>
      <div className="account-activity-today"><dt>{t('onlineToday')}</dt><dd>{number.format(summary.dailyOnlineUsers)}</dd></div>
    </dl>
    <p className="account-activity-note muted">{t('onlineTodayDetail', { date })}</p>
  </section>;
}
