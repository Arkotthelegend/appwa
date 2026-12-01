import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

type Mode = 'light' | 'dark';
const modeKey = 'reed_admin_theme';
const systemQuery = '(prefers-color-scheme: dark)';

function savedMode(): Mode | undefined {
  try {
    const saved = localStorage.getItem(modeKey);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* Use the system preference when storage is unavailable. */ }
}

export function ThemeToggle() {
  const { t } = useI18n();
  const [override, setOverride] = useState(savedMode);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(systemQuery).matches);
  const mode = override ?? (systemDark ? 'dark' : 'light');

  useEffect(() => {
    if (override) return;
    const query = window.matchMedia(systemQuery);
    const update = () => setSystemDark(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [override]);

  useEffect(() => {
    document.documentElement.dataset.theme = mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'dark' ? '#0b0e11' : '#fafafa');
  }, [mode]);

  const label = t(mode === 'dark' ? 'useLightTheme' : 'useDarkTheme');
  const Icon = mode === 'dark' ? Sun : Moon;
  return <Button variant="outline" size="icon" className="theme-toggle" aria-label={label} title={label}
    onClick={() => {
      const next = mode === 'dark' ? 'light' : 'dark';
      setOverride(next);
      try { localStorage.setItem(modeKey, next); } catch { /* The current view still updates. */ }
    }}>
    <Icon size={17} aria-hidden="true" />
  </Button>;
}
