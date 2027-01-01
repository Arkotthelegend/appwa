import { lazy, Suspense } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useI18n } from './i18n';

const AppReleaseDesk = lazy(() => import('./AppReleaseDesk'));
const AppTextDesk = lazy(() => import('./AppTextDesk'));

export default function AppSettingsDesk({
  canRelease,
  canAppText,
  view,
  onViewChange,
  onDirtyChange,
}: {
  canRelease: boolean;
  canAppText: boolean;
  view: 'release' | 'text';
  onViewChange: (view: 'release' | 'text') => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { lang, t } = useI18n();
  const activeView: 'release' | 'text' =
    view === 'release' && canRelease ? 'release' : canAppText ? 'text' : 'release';

  return (
    <section className="stack">
      {canRelease && canAppText && (
        <div
          className="desk-tabs"
          role="group"
          aria-label={lang === 'en' ? 'App settings' : 'အက်ပ် ဆက်တင်များ'}
        >
          <button
            type="button"
            aria-current={activeView === 'release' ? 'page' : undefined}
            onClick={() => onViewChange('release')}
          >
            {lang === 'en' ? 'App updates' : 'အက်ပ် အပ်ဒိတ်များ'}
          </button>
          <button
            type="button"
            aria-current={activeView === 'text' ? 'page' : undefined}
            onClick={() => onViewChange('text')}
          >
            {lang === 'en' ? 'App text (Advanced)' : 'အက်ပ်စာသားများ (အဆင့်မြင့်)'}
          </button>
        </div>
      )}

      {activeView === 'text' && (
        <div className="app-settings-caution" role="note">
          <AlertTriangle size={17} className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            {lang === 'en'
              ? 'Advanced: this edits the unified Android UI text (English, Myanmar, or mixed) seen by all learners. Keep placeholders like %1$s intact and preview changes before publishing.'
              : 'အဆင့်မြင့် ဆက်တင်: ဤနေရာမှ Android အက်ပ်တစ်ခုလုံးတွင် ပြသမည့် စာသားများ (English၊ မြန်မာ သို့မဟုတ် ရောစပ်စာသား) ကို ပြင်ဆင်နိုင်ပါသည်။ %1$s ကဲ့သို့ အမှတ်အသားများကို မပြောင်းဘဲ မထုတ်ပြန်မီ အမြဲကြိုကြည့်ပါ။'}
          </span>
        </div>
      )}

      <Suspense fallback={<div role="status" aria-label={t('loading')} className="h-48 rounded-xl skeleton" />}>
        {activeView === 'release' && canRelease ? (
          <AppReleaseDesk onDirtyChange={onDirtyChange} />
        ) : (
          <AppTextDesk onDirtyChange={onDirtyChange} />
        )}
      </Suspense>
    </section>
  );
}
