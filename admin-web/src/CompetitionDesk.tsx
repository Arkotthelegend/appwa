import { useI18n } from './i18n';
import type { Subject } from './api';
import { CustomCompetitionsAdmin } from './CustomCompetitionsAdmin';
import { CustomCompetitionSubmissionsAdmin } from './CustomCompetitionSubmissionsAdmin';
import { DailyExamAutomation } from './DailyExamAutomation';

export type CompetitionView = 'automation' | 'custom' | 'submissions';

export function CompetitionDesk({
  view = 'automation',
  competitionId,
  superadmin = false,
  onViewChange,
  onDirtyChange,
}: {
  subjects?: Subject[];
  view?: CompetitionView;
  competitionId?: string;
  superadmin?: boolean;
  onViewChange?: (view: CompetitionView, competitionId?: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { lang, localize } = useI18n();
  const tr = (en: string, my: string) => (lang === 'en' ? en : my);

  return (
    <div className="stack">
      <div className="desk-tabs" role="group" aria-label={localize('ပြိုင်ပွဲ စီမံခန့်ခွဲမှု')}>
        <button
          type="button"
          aria-current={view === 'automation' ? 'page' : undefined}
          onClick={() => onViewChange?.('automation')}
        >
          {tr('Daily Exam Automation', 'နေ့စဉ် စာမေးပွဲ အလိုအလျောက် စနစ်')}
        </button>
        <button
          type="button"
          aria-current={view === 'custom' ? 'page' : undefined}
          onClick={() => onViewChange?.('custom')}
        >
          {tr('Custom Competitions', 'စိတ်ကြိုက် ပြိုင်ပွဲများ')}
        </button>
        <button
          type="button"
          aria-current={view === 'submissions' ? 'page' : undefined}
          onClick={() => onViewChange?.('submissions', competitionId)}
        >
          {tr('Answer Sheets', 'အဖြေလွှာများ')}
        </button>
      </div>

      {view === 'automation' && <DailyExamAutomation onDirtyChange={onDirtyChange} />}
      {view === 'custom' && (
        <CustomCompetitionsAdmin
          superadmin={superadmin}
          onDirtyChange={onDirtyChange}
          onInspectSubmissions={(id) => onViewChange?.('submissions', id)}
        />
      )}
      {view === 'submissions' && (
        <CustomCompetitionSubmissionsAdmin
          superadmin={superadmin}
          initialCompetitionId={competitionId}
          onCompetitionFilterChange={(id) => onViewChange?.('submissions', id)}
        />
      )}
    </div>
  );
}
