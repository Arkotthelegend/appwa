import { useEffect, useState, type FormEvent } from 'react';
import { Copy, Download, RefreshCw, Trash2, Upload } from 'lucide-react';
import { AdminDialog, type AdminDialogState } from './AdminDialog';
import { api, message } from './api';
import { useI18n } from './i18n';
import { Button } from './components/ui/button';

type AppReleaseRecord = {
  id: string;
  versionCode: number;
  versionName: string;
  minVersionCode: number;
  apkUrl: string;
  sha256: string;
  notesEn: string;
  notesMy: string;
  version: number;
  updatedAt: string;
};

type Workspace = {
  release: AppReleaseRecord | null;
  version: number;
};

type FormState = {
  versionCode: string;
  versionName: string;
  minVersionCode: string;
  apkUrl: string;
  sha256: string;
  notesEn: string;
  notesMy: string;
};

const emptyForm: FormState = {
  versionCode: '1',
  versionName: '1.0.0',
  minVersionCode: '1',
  apkUrl: '',
  sha256: '',
  notesEn: '',
  notesMy: '',
};

const toForm = (release: AppReleaseRecord | null): FormState =>
  release
    ? {
        versionCode: String(release.versionCode),
        versionName: release.versionName,
        minVersionCode: String(release.minVersionCode),
        apkUrl: release.apkUrl,
        sha256: release.sha256,
        notesEn: release.notesEn,
        notesMy: release.notesMy,
      }
    : emptyForm;

const field = 'w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink focus:outline-2 focus:outline-primary';
const endpoint = '/admin/app-release';

export default function AppReleaseDesk({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { lang } = useI18n();
  const t = (en: string, my: string) => (lang === 'en' ? en : my);
  const apiBase = String(import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
  const [data, setData] = useState<Workspace>();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);

  const initial = toForm(data?.release ?? null);
  const dirty = !!data && (Object.keys(emptyForm) as (keyof FormState)[]).some((k) => form[k] !== initial[k]);

  useEffect(() => {
    onDirtyChange(dirty);
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      onDirtyChange(false);
    };
  }, [dirty, onDirtyChange]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  async function load() {
    const result = await api<Workspace>(endpoint);
    setData(result);
    setForm(toForm(result.release));
  }

  useEffect(() => {
    void run(load);
  }, []);

  async function publish(event: FormEvent) {
    event.preventDefault();
    if (!data || busy) return;
    const versionCode = Number(form.versionCode);
    const minVersionCode = Number(form.minVersionCode);
    if (!Number.isInteger(versionCode) || versionCode < 1) {
      setError(t('Version code must be a positive integer.', 'Version code သည် အပေါင်းကိန်းပြည့် ဖြစ်ရပါမည်။'));
      return;
    }
    if (!Number.isInteger(minVersionCode) || minVersionCode < 1 || minVersionCode > versionCode) {
      setError(
        t(
          'Minimum version code must be between 1 and version code.',
          'အနည်းဆုံး version code သည် 1 နှင့် version code ကြား ဖြစ်ရပါမည်။',
        ),
      );
      return;
    }
    const sha256 = form.sha256.trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(sha256)) {
      setError(
        t(
          'Enter the 64-character hexadecimal SHA-256 checksum of the signed APK.',
          'လက်မှတ်ထိုးထားသော APK ၏ စာလုံး ၆၄ လုံးပါ SHA-256 checksum ကို ထည့်ပါ။',
        ),
      );
      return;
    }
    await run(async () => {
      const saved = await api<Workspace>(endpoint, {
        method: 'PUT',
        body: {
          version: data.version,
          versionCode,
          versionName: form.versionName.trim(),
          minVersionCode,
          apkUrl: form.apkUrl.trim(),
          sha256,
          notesEn: form.notesEn.trim(),
          notesMy: form.notesMy.trim(),
        },
      });
      setData(saved);
      setForm(toForm(saved.release));
      setNotice(
        t(
          `Published Reed v${saved.release?.versionName} (${saved.release?.versionCode}).`,
          `Reed v${saved.release?.versionName} (${saved.release?.versionCode}) ကို ထုတ်ပြန်ပြီးပါပြီ။`,
        ),
      );
    });
  }

  function clearRelease() {
    if (!data?.release || busy) return;
    setDialog({
      title: t('Pause / clear release', 'Release ဖယ်ရှားရန်'),
      description: t(
        'Pause in-app updates and clear the published APK release?',
        'အက်ပ်အတွင်း အပ်ဒိတ်များကို ရပ်ပြီး ထုတ်ပြန်ထားသော release ကို ဖယ်ရှားမည်လား။',
      ),
      summary: `Reed v${data.release.versionName} (code ${data.release.versionCode})`,
      confirmLabel: t('Clear release', 'ဖယ်ရှားမည်'),
      tone: 'destructive',
      onConfirm: () => {
        void run(async () => {
          await api<{ cleared: boolean }>(endpoint, { method: 'DELETE' });
          setData({ release: null, version: 0 });
          setForm(emptyForm);
          setNotice(t('Published release cleared.', 'ထုတ်ပြန်ထားသော release ကို ဖယ်ရှားပြီးပါပြီ။'));
        });
      },
    });
  }

  async function downloadChapter1Bundle() {
    if (busy) return;
    await run(async () => {
      const bundle = await api<{
        formatVersion: number;
        topicCount: number;
        questionCount: number;
      }>(`${endpoint}/chapter1-bundle`);
      const json = JSON.stringify(bundle);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'chapter1_bundle.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(
        t(
          `Downloaded chapter1_bundle.json (${bundle.topicCount} topics, ${bundle.questionCount} questions, ${Math.round(blob.size / 1024)} KiB raw).`,
          `chapter1_bundle.json ဒေါင်းလုဒ်လုပ်ပြီးပါပြီ (အခန်း ${bundle.topicCount} ခု၊ မေးခွန်း ${bundle.questionCount} ပုဒ်၊ ${Math.round(blob.size / 1024)} KiB)။`,
        ),
      );
    });
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(t('Copied URL to clipboard.', 'URL ကို ကူးယူပြီးပါပြီ။'));
    } catch {
      setError(t('Could not copy automatically. Please copy manually.', 'အလိုအလျောက် ကူးယူ၍ မရပါ။'));
    }
  }

  if (!data) {
    return error ? (
      <div role="alert" className="panel stack">
        <p>{error}</p>
        <Button onClick={() => run(load)}>{t('Retry', 'ပြန်စမ်းရန်')}</Button>
      </div>
    ) : (
      <p>{t('Loading app update settings…', 'အက်ပ် အပ်ဒိတ်ဆက်တင်များ ရယူနေသည်…')}</p>
    );
  }

  const downloadEndpoint = apiBase ? `${apiBase}/v1/app-release/download` : '/v1/app-release/download';
  const metadataEndpoint = apiBase ? `${apiBase}/v1/app-release` : '/v1/app-release';

  return (
    <section className="stack">
      <div className="panel stack">
        <div className="section-head">
          <h2>{t('Direct APK updates', 'တိုက်ရိုက် APK အပ်ဒိတ်များ')}</h2>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void run(load)}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t('Reload', 'ပြန်ရယူရန်')}</span>
          </Button>
        </div>
        <p className="text-sm text-muted">
          {data.release
            ? t(
                `Live release: v${data.release.versionName} (code ${data.release.versionCode}, minimum ${data.release.minVersionCode}).`,
                `လက်ရှိထုတ်ပြန်ထားသည်: v${data.release.versionName} (code ${data.release.versionCode}၊ အနည်းဆုံး ${data.release.minVersionCode})။`,
              )
            : t('Not published yet. Direct APK update prompts are currently paused.', 'မထုတ်ပြန်ရသေးပါ။ အက်ပ်အတွင်း အပ်ဒိတ်သတိပေးချက်များကို ရပ်ထားပါသည်။')}
        </p>

        <div className="grid gap-2 text-sm">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
            <div className="min-w-0">
              <div className="font-medium">{t('Landing page download link (always redirects to latest)', 'Website Download လင့်ခ် (နောက်ဆုံး APK သို့ အလိုအလျောက် ညွှန်းပေးသည်)')}</div>
              <code className="text-xs break-all text-muted">{downloadEndpoint}</code>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => void copy(downloadEndpoint)}>
              <Copy className="w-3.5 h-3.5" />
            </Button>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
            <div className="min-w-0">
              <div className="font-medium">{t('Public release metadata JSON', 'အများသုံး Release Metadata JSON')}</div>
              <code className="text-xs break-all text-muted">{metadataEndpoint}</code>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => void copy(metadataEndpoint)}>
              <Copy className="w-3.5 h-3.5" />
            </Button>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
            <div className="min-w-0">
              <div className="font-medium">
                {t(
                  'Bundled Free Chapter 1 snapshot (for Android APK assets)',
                  'APK ထဲထည့်ရန် အခမဲ့ အခန်း (၁) မေးခွန်းဖိုင် (chapter1_bundle.json)',
                )}
              </div>
              <code className="text-xs break-all text-muted">android-app/app/src/main/assets/chapter1_bundle.json</code>
            </div>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void downloadChapter1Bundle()}>
              <Download className="w-3.5 h-3.5" />
              <span>{t('Download', 'ဒေါင်းလုဒ်')}</span>
            </Button>
          </div>
        </div>
      </div>

      <form className="panel stack" onSubmit={publish}>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="stack gap-1">
            <span>{t('Version code', 'Version code')}</span>
            <input
              required
              type="number"
              min={1}
              className={field}
              value={form.versionCode}
              onChange={(e) => setForm({ ...form, versionCode: e.target.value })}
            />
          </label>
          <label className="stack gap-1">
            <span>{t('Version name', 'Version name')}</span>
            <input
              required
              type="text"
              maxLength={40}
              placeholder="1.0.1"
              className={field}
              value={form.versionName}
              onChange={(e) => setForm({ ...form, versionName: e.target.value })}
            />
          </label>
          <label className="stack gap-1">
            <span>{t('Minimum version code', 'အနည်းဆုံး version code')}</span>
            <input
              required
              type="number"
              min={1}
              className={field}
              value={form.minVersionCode}
              onChange={(e) => setForm({ ...form, minVersionCode: e.target.value })}
            />
          </label>
        </div>
        <p className="text-xs text-muted">
          {t(
            'Devices with a version code lower than the minimum version code will see a required update prompt.',
            'အနည်းဆုံး version code ထက် နိမ့်သော အက်ပ်များသည် မဖြစ်မနေ အပ်ဒိတ်လုပ်ရန် သတိပေးချက် မြင်ရပါမည်။',
          )}
        </p>

        <label className="stack gap-1">
          <span>{t('Direct HTTPS APK URL', 'တိုက်ရိုက် HTTPS APK လင့်ခ်')}</span>
          <input
            required
            type="url"
            maxLength={500}
            placeholder="https://downloads.example.com/Reed-1.0.1.apk"
            className={field}
            value={form.apkUrl}
            onChange={(e) => setForm({ ...form, apkUrl: e.target.value })}
          />
        </label>

        <label className="stack gap-1">
          <span>{t('APK SHA-256 checksum (64 hex chars)', 'APK SHA-256 checksum (စာလုံး ၆၄ လုံး)')}</span>
          <input
            required
            type="text"
            maxLength={64}
            spellCheck={false}
            placeholder="5b15a269..."
            className={`${field} font-mono text-xs`}
            value={form.sha256}
            onChange={(e) => setForm({ ...form, sha256: e.target.value })}
          />
        </label>

        <label className="stack gap-1">
          <span>{t('Release notes (English)', 'ပြောင်းလဲမှုမှတ်စု (အင်္ဂလိပ်)')}</span>
          <textarea
            rows={3}
            maxLength={1000}
            className={field}
            value={form.notesEn}
            onChange={(e) => setForm({ ...form, notesEn: e.target.value })}
          />
        </label>

        <label className="stack gap-1">
          <span>{t('Release notes (Myanmar)', 'ပြောင်းလဲမှုမှတ်စု (မြန်မာ)')}</span>
          <textarea
            rows={3}
            maxLength={1000}
            className={field}
            value={form.notesMy}
            onChange={(e) => setForm({ ...form, notesMy: e.target.value })}
          />
        </label>

        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {notice}
          </div>
        )}

        <div className="actions">
          <Button type="submit" disabled={busy}>
            <Upload className="w-4 h-4" />
            <span>{t('Publish update', 'အပ်ဒိတ် ထုတ်ပြန်ရန်')}</span>
          </Button>
          {data.release && (
            <Button type="button" variant="outline" disabled={busy} onClick={clearRelease}>
              <Trash2 className="w-4 h-4" />
              <span>{t('Pause / clear release', 'Release ဖယ်ရှားရန်')}</span>
            </Button>
          )}
        </div>
      </form>
      <AdminDialog state={dialog} onClose={() => setDialog(null)} />
    </section>
  );
}
