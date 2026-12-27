import { useEffect, useState, type FormEvent } from 'react';
import { Bell, Eye, EyeOff, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AdminDialog, type AdminDialogState } from './AdminDialog';
import { api, message } from './api';
import { useI18n } from './i18n';
import { Button } from './components/ui/button';

type AnnouncementKind = 'UPDATE' | 'ANNOUNCEMENT';

type AnnouncementRecord = {
  id: string;
  kind: AnnouncementKind;
  titleEn: string;
  titleMy: string;
  bodyEn: string;
  bodyMy: string;
  published: boolean;
  createdAt: string;
  updatedAt: string;
};

type FormState = {
  kind: AnnouncementKind;
  titleEn: string;
  titleMy: string;
  bodyEn: string;
  bodyMy: string;
  published: boolean;
};

const emptyForm: FormState = {
  kind: 'UPDATE',
  titleEn: '',
  titleMy: '',
  bodyEn: '',
  bodyMy: '',
  published: true,
};

const toForm = (item: AnnouncementRecord): FormState => ({
  kind: item.kind,
  titleEn: item.titleEn,
  titleMy: item.titleMy,
  bodyEn: item.bodyEn,
  bodyMy: item.bodyMy,
  published: item.published,
});

const field = 'w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink focus:outline-2 focus:outline-primary';
const endpoint = '/admin/announcements';

export default function AnnouncementsDesk({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { lang, formatDate } = useI18n();
  const t = (en: string, my: string) => (lang === 'en' ? en : my);
  const [items, setItems] = useState<AnnouncementRecord[]>([]);
  const [editing, setEditing] = useState<AnnouncementRecord | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);

  const baseline = editing ? toForm(editing) : emptyForm;
  const dirty =
    form.kind !== baseline.kind ||
    form.titleEn !== baseline.titleEn ||
    form.titleMy !== baseline.titleMy ||
    form.bodyEn !== baseline.bodyEn ||
    form.bodyMy !== baseline.bodyMy ||
    form.published !== baseline.published;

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
    const list = await api<AnnouncementRecord[]>(endpoint);
    setItems(list);
  }

  useEffect(() => {
    void run(load);
  }, []);

  function resetForm() {
    setEditing(null);
    setForm(emptyForm);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const payload = {
      kind: form.kind,
      titleEn: form.titleEn.trim(),
      titleMy: form.titleMy.trim(),
      bodyEn: form.bodyEn.trim(),
      bodyMy: form.bodyMy.trim(),
      published: form.published,
    };
    if (!payload.titleEn || !payload.titleMy || !payload.bodyEn || !payload.bodyMy) {
      setError(
        t(
          'Enter both English and Myanmar titles and message bodies.',
          'အင်္ဂလိပ်နှင့် မြန်မာ ခေါင်းစဉ်နှင့် စာသား နှစ်မျိုးလုံး ထည့်ပါ။',
        ),
      );
      return;
    }
    await run(async () => {
      if (editing) {
        const updated = await api<AnnouncementRecord>(`${endpoint}/${encodeURIComponent(editing.id)}`, {
          method: 'PATCH',
          body: payload,
        });
        setItems((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
        setEditing(null);
        setForm(emptyForm);
        setNotice(t('Notice updated.', 'အသိပေးချက်ကို ပြင်ဆင်ပြီးပါပြီ။'));
      } else {
        const created = await api<AnnouncementRecord>(endpoint, {
          method: 'POST',
          body: payload,
        });
        setItems((prev) => [created, ...prev]);
        setForm(emptyForm);
        setNotice(
          created.published
            ? t('Notice published to learners.', 'အသိပေးချက်ကို သင်ယူသူများထံ ထုတ်ပြန်ပြီးပါပြီ။')
            : t('Notice saved as hidden draft.', 'အသိပေးချက်ကို မူကြမ်းအဖြစ် သိမ်းပြီးပါပြီ။'),
        );
      }
    });
  }

  async function togglePublished(item: AnnouncementRecord) {
    await run(async () => {
      const updated = await api<AnnouncementRecord>(`${endpoint}/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: { published: !item.published },
      });
      setItems((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      if (editing?.id === updated.id) {
        setEditing(updated);
        setForm(toForm(updated));
      }
      setNotice(
        updated.published
          ? t('Notice published.', 'အသိပေးချက်ကို ထုတ်ပြန်ပြီးပါပြီ။')
          : t('Notice hidden from learners.', 'အသိပေးချက်ကို ဖျောက်ထားပြီးပါပြီ။'),
      );
    });
  }

  function remove(item: AnnouncementRecord) {
    setDialog({
      title: t('Delete learner notice', 'အသိပေးချက် ဖျက်ရန်'),
      description: t(
        'Learners will no longer see this notice in the app.',
        'သင်ယူသူများ ဤအသိပေးချက်ကို အက်ပ်တွင် ဆက်လက်မမြင်ရတော့ပါ။',
      ),
      summary: lang === 'en' ? item.titleEn : item.titleMy,
      confirmLabel: t('Delete', 'ဖျက်ရန်'),
      tone: 'destructive',
      onConfirm: () => {
        void run(async () => {
          await api(`${endpoint}/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
          setItems((prev) => prev.filter((row) => row.id !== item.id));
          if (editing?.id === item.id) resetForm();
          setNotice(t('Notice deleted.', 'အသိပေးချက်ကို ဖျက်ပြီးပါပြီ။'));
        });
      },
    });
  }

  return (
    <section className="stack">
      <div className="panel stack">
        <div className="section-head">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary" aria-hidden="true" />
            <h2>
              {editing
                ? t('Edit learner notice', 'အသိပေးချက် ပြင်ဆင်ရန်')
                : t('New learner notice', 'အသိပေးချက် အသစ်')}
            </h2>
          </div>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run(load)}>
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            {t('Reload', 'ပြန်ဖွင့်ရန်')}
          </Button>
        </div>

        <p className="muted text-sm">
          {t(
            'Published notices appear in the Android app under the Updates & Account tab of the Notifications screen. Replies to question reports, payment reviews, and support tickets automatically notify the affected learner.',
            'ထုတ်ပြန်ထားသော အသိပေးချက်များသည် Android အက်ပ်ရှိ အသိပေးချက် စာမျက်နှာ၏ အပ်ဒိတ်နှင့် အကောင့် တက်ဘ်တွင် ပေါ်ပါမည်။ မေးခွန်းတိုင်ကြားချက်၊ ငွေပေးချေမှုနှင့် အကူအညီတောင်းဆိုချက် အကြောင်းပြန်ချက်များကို သက်ဆိုင်ရာ သင်ယူသူထံ အလိုအလျောက် အသိပေးပါမည်။',
          )}
        </p>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}

        <form className="stack" onSubmit={(e) => void submit(e)}>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="stack">
              <span className="text-sm font-medium">{t('Type', 'အမျိုးအစား')}</span>
              <select
                className={field}
                value={form.kind}
                disabled={busy}
                onChange={(e) => setForm((prev) => ({ ...prev, kind: e.target.value as AnnouncementKind }))}
              >
                <option value="UPDATE">{t('Update', 'အပ်ဒိတ်')}</option>
                <option value="ANNOUNCEMENT">{t('Announcement', 'ကြေညာချက်')}</option>
              </select>
            </label>
            <label className="flex items-center gap-2.5 self-end pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.published}
                disabled={busy}
                onChange={(e) => setForm((prev) => ({ ...prev, published: e.target.checked }))}
              />
              <span className="text-sm font-medium">
                {t('Published (visible to learners)', 'ထုတ်ပြန်မည် (သင်ယူသူများ မြင်ရမည်)')}
              </span>
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="stack">
              <span className="text-sm font-medium">{t('Title (English)', 'ခေါင်းစဉ် (English)')}</span>
              <input
                className={field}
                required
                maxLength={160}
                disabled={busy}
                value={form.titleEn}
                onChange={(e) => setForm((prev) => ({ ...prev, titleEn: e.target.value }))}
                placeholder={t('e.g. New Grade 12 physics notes', 'ဥပမာ - Grade 12 ရူပဗေဒ မှတ်စုအသစ်')}
              />
            </label>
            <label className="stack">
              <span className="text-sm font-medium">{t('Title (Myanmar)', 'ခေါင်းစဉ် (မြန်မာ)')}</span>
              <input
                className={field}
                required
                maxLength={160}
                disabled={busy}
                value={form.titleMy}
                onChange={(e) => setForm((prev) => ({ ...prev, titleMy: e.target.value }))}
                placeholder="ဥပမာ - Grade 12 ရူပဗေဒ မှတ်စုအသစ်"
              />
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="stack">
              <span className="text-sm font-medium">{t('Message (English)', 'စာသား (English)')}</span>
              <textarea
                className={field}
                required
                rows={4}
                maxLength={2000}
                disabled={busy}
                value={form.bodyEn}
                onChange={(e) => setForm((prev) => ({ ...prev, bodyEn: e.target.value }))}
              />
            </label>
            <label className="stack">
              <span className="text-sm font-medium">{t('Message (Myanmar)', 'စာသား (မြန်မာ)')}</span>
              <textarea
                className={field}
                required
                rows={4}
                maxLength={2000}
                disabled={busy}
                value={form.bodyMy}
                onChange={(e) => setForm((prev) => ({ ...prev, bodyMy: e.target.value }))}
              />
            </label>
          </div>

          <div className="actions">
            <Button type="submit" disabled={busy}>
              {editing ? (
                <>
                  <Pencil className="w-4 h-4 mr-1.5" />
                  {t('Save changes', 'ပြင်ဆင်မှု သိမ်းရန်')}
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 mr-1.5" />
                  {form.published ? t('Publish notice', 'အသိပေးချက် ထုတ်ပြန်ရန်') : t('Save draft', 'မူကြမ်း သိမ်းရန်')}
                </>
              )}
            </Button>
            {editing && (
              <Button type="button" variant="outline" disabled={busy} onClick={resetForm}>
                {t('Cancel edit', 'ပြင်ဆင်မှု ပယ်ဖျက်ရန်')}
              </Button>
            )}
          </div>
        </form>
      </div>

      <div className="panel stack">
        <h2>{t('Published & draft notices', 'ထုတ်ပြန်ပြီးနှင့် မူကြမ်း အသိပေးချက်များ')}</h2>
        {items.length === 0 ? (
          <p className="muted text-sm">{t('No learner notices yet.', 'အသိပေးချက် မရှိသေးပါ။')}</p>
        ) : (
          <div className="stack">
            {items.map((item) => (
              <article key={item.id} className="register stack">
                <div className="section-head">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="status">
                      {item.kind === 'UPDATE' ? t('Update', 'အပ်ဒိတ်') : t('Announcement', 'ကြေညာချက်')}
                    </span>
                    <span className="status">
                      {item.published ? t('Published', 'ထုတ်ပြန်ပြီး') : t('Hidden', 'ဖျောက်ထားသည်')}
                    </span>
                  </div>
                  <span className="muted text-xs">{formatDate(item.createdAt)}</span>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="font-semibold text-sm">{item.titleEn}</p>
                    <p className="muted text-sm whitespace-pre-wrap">{item.bodyEn}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-sm">{item.titleMy}</p>
                    <p className="muted text-sm whitespace-pre-wrap">{item.bodyMy}</p>
                  </div>
                </div>

                <div className="actions">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setEditing(item);
                      setForm(toForm(item));
                      setError('');
                      setNotice('');
                    }}
                  >
                    <Pencil className="w-3.5 h-3.5 mr-1.5" />
                    {t('Edit', 'ပြင်ဆင်ရန်')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void togglePublished(item)}
                  >
                    {item.published ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 mr-1.5" />
                        {t('Hide', 'ဖျောက်ရန်')}
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 mr-1.5" />
                        {t('Publish', 'ထုတ်ပြန်ရန်')}
                      </>
                    )}
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void remove(item)}>
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    {t('Delete', 'ဖျက်ရန်')}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
      <AdminDialog state={dialog} onClose={() => setDialog(null)} />
    </section>
  );
}
