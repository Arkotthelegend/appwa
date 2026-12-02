import { Lightbulb } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

const tips = ['loadingTipQueues', 'loadingTipPublish', 'loadingTipLinks'] as const;
type Phase = 'session' | 'connecting' | 'dashboard';

export function AdminLoading({ phase }: { phase: Phase }) {
  const { t } = useI18n();
  const [extended, setExtended] = useState(false);
  const [tip, setTip] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => setExtended(true), 1_500);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (!extended || paused) return;
    const interval = window.setInterval(() => setTip(index => (index + 1) % tips.length), 9_000);
    return () => window.clearInterval(interval);
  }, [extended, paused]);

  const Heading = phase === 'dashboard' ? 'h2' : 'h1';
  const title = phase === 'session' ? 'loadingSession' : phase === 'connecting' ? 'loadingConnection' : 'loadingDashboard';
  return (
    <section className="admin-loading" aria-label={t('loading')}>
      <div className="admin-loading-inner">
        <div className="admin-loading-mark" aria-hidden="true">
          <img src="/reed-logo.png" alt="" width={36} height={36} />
        </div>
        <div className="admin-loading-status" role="status">
          <Heading>{t(title)}</Heading>
          {extended && <p>{t(phase === 'session' ? 'loadingSessionWait' : 'loadingServerWait')}</p>}
        </div>
        <div className="admin-loading-tip" hidden={!extended || phase === 'session'}>
          <Lightbulb size={19} aria-hidden="true" />
          <div>
            <h3>{t('loadingTipTitle')}</h3>
            <p>{t(tips[tip]!)}</p>
            <Button variant="ghost" size="sm" onClick={() => setPaused(value => !value)}>
              {t(paused ? 'loadingResumeTips' : 'loadingPauseTips')}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
