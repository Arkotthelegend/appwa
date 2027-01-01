import { useEffect, useState } from 'react';
import { Eye, RotateCcw, Save, Upload } from 'lucide-react';
import { api, message } from './api';
import { useI18n } from './i18n';
import { Button } from './components/ui/button';

type Pair = Record<'en' | 'my', string>;
type Copy = Record<string, Partial<Pair>>;
type Draft = Record<string, string>;
type Workspace = {
  defaults: Record<string, Pair>;
  version: number;
  overrides: Copy;
  liveVersion: number;
  live: Copy;
  history: { version: number; published: boolean; createdAt: string }[];
};
const endpoint = '/admin/app-text';
const pageSize = 12;
const field = 'rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink focus:outline-2 focus:outline-primary';
const tokens = (s: string) => (s.match(/%(?:[1-9]\d*\$[sd]|%|.?)/g) ?? []).sort().join('|');
const pickText = (defaults: Record<string, Pair>, copy: Copy, key: string) =>
  copy[key]?.en ?? copy[key]?.my ?? defaults[key]!.en;
const toDraft = (defaults: Record<string, Pair>, copy: Copy): Draft =>
  Object.fromEntries(Object.keys(defaults).map(key => [key, pickText(defaults, copy, key)]));

export default function AppTextDesk({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { lang } = useI18n();
  const t = (en: string, my: string) => lang === 'en' ? en : my;
  const [data, setData] = useState<Workspace>();
  const [draft, setDraft] = useState<Draft>({});
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [page, setPage] = useState(0);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  async function load() {
    const result = await api<Workspace>(endpoint);
    setData(result);
    setDraft(toDraft(result.defaults, result.overrides));
    setPreview(false);
    setPage(0);
  }
  useEffect(() => { void run(load); }, []);
  useEffect(() => {
    const dirty = !!data && Object.keys(data.defaults).some(key => {
      const workingValue = pickText(data.defaults, data.overrides, key);
      return (draft[key] ?? workingValue) !== workingValue;
    });
    onDirtyChange(dirty);
    const warn = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); onDirtyChange(false); };
  }, [data, draft, onDirtyChange]);
  if (!data) return error ? <div role="alert">{error} <Button onClick={() => run(load)}>{t('Retry', 'ပြန်စမ်းရန်')}</Button></div>
    : <p>{t('Loading app text…', 'စာသားများ ရယူနေသည်…')}</p>;

  const { defaults, overrides, live, version, liveVersion, history } = data;
  const tabs = ['home_tab_today', 'home_tab_study', 'home_tab_past', 'home_tab_notes', 'home_tab_account'];
  const keys = [...new Set([...tabs.filter(k => Object.hasOwn(defaults, k)), ...Object.keys(defaults)])];
  const workingValue = (key: string) => pickText(defaults, overrides, key);
  const liveValue = (key: string) => pickText(defaults, live, key);
  const draftValue = (key: string) => draft[key] ?? workingValue(key);
  const pending = keys.filter(key => draftValue(key) !== liveValue(key));
  const changes = keys.flatMap(key => {
    const text = draftValue(key);
    return text === workingValue(key) ? [] : [{ key, text }];
  });
  const invalid = changes.find(({ key, text }) => !text.trim() || text.length > 2000 || tokens(text) !== tokens(defaults[key]!.en));
  const query = search.trim().toLowerCase();
  const filtered = preview ? pending : keys.filter(key =>
    (group === 'edited' ? draftValue(key) !== defaults[key]!.en : key.startsWith(group)) &&
    [key, draftValue(key), defaults[key]!.en, defaults[key]!.my, workingValue(key), liveValue(key)].join(' ').toLowerCase().includes(query));
  const last = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const index = Math.min(page, last);
  const confirmReplace = () => !changes.length || window.confirm(t('Replace unsaved edits?', 'မသိမ်းရသေးသော ပြင်ဆင်ချက်များကို အစားထိုးမလား။'));
  function review(next: Draft) {
    setDraft(next);
    setPage(0);
    setPreview(true);
  }
  function save(publish: boolean) {
    if (publish && !window.confirm(t('Publish all previewed changes to learners?', 'ပြင်ဆင်ချက်အားလုံးကို သင်ယူသူများထံ ထုတ်ပြန်မလား။'))) return;
    void run(async () => {
      await api(endpoint, { method: 'POST', body: { version, publish, changes } });
      await load();
      setNotice(publish ? t('Published', 'ထုတ်ပြန်ပြီးပါပြီ') : t('Draft saved', 'မူကြမ်း သိမ်းပြီးပါပြီ'));
    });
  }
  async function exportFile() {
    const { default: write } = await import('write-excel-file/browser');
    await write([
      ['Key', 'Text', 'English default', 'မြန်မာ မူလ', 'Version'],
      ...keys.map(k => [k, draftValue(k), defaults[k]!.en, defaults[k]!.my, version]),
    ], { columns: [{ width: 36 }, { width: 65 }, { width: 45 }, { width: 55 }, { width: 12 }] }).toFile('Reed-' + version + '.xlsx');
  }
  async function importFile(file: File) {
    const { readSheet } = await import('read-excel-file/browser');
    if (file.size > 5_000_000) return setError(t('Choose a file under 5 MB.', '၅ MB အောက် ဖိုင်ကို ရွေးပါ။'));
    const rows = await readSheet(file, { trim: false }).catch(() => null);
    if (!rows) return setError(t('Cannot read this workbook.', 'ဖိုင်ကို ဖတ်မရပါ။'));
    const next: Draft = { ...draft };
    const seen = new Set<string>();
    if (rows.shift()?.join('|') !== 'Key|Text|English default|မြန်မာ မူလ|Version' || !rows.length) {
      return setError(t('Use a Reed export.', 'Reed မှ ထုတ်ထားသည့်ဖိုင်ကို သုံးပါ။'));
    }
    for (const [key, text, , , v] of rows) {
      if (typeof key !== 'string' || !Object.hasOwn(defaults, key) || seen.has(key) || typeof text !== 'string' || v !== version) {
        return setError(t('Check the key, text and version in row ', 'အတန်းရှိ အချက်အလက်များကို စစ်ပါ ') + (seen.size + 2));
      }
      seen.add(key);
      next[key] = text;
    }
    review(next);
  }
  return <fieldset disabled={busy} className="min-w-0 space-y-4 text-ink">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-semibold">{preview ? t('Review changes', 'ပြင်ဆင်ချက်များ စစ်ဆေးရန်') : t('Android app text', 'Android အက်ပ်စာသားများ')}</h2>
        <p role="status" className="mt-1 text-sm text-slate-600">{notice} {t('Published', 'ထုတ်ပြန်ပြီး')} v{liveVersion} · {t('Working version', 'လက်ရှိမူ')} v{version} · {changes.length} {t('unsaved edits', 'မသိမ်းရသေးပါ')}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={!changes.length || !!invalid} onClick={() => save(false)}><Save size={16}/>{t('Save draft', 'မူကြမ်းသိမ်းရန်')}</Button>
        <Button variant={preview ? 'outline' : 'default'} onClick={() => { setPreview(!preview); setPage(0); }}><Eye size={16}/>{preview ? t('Edit', 'ပြင်ရန်') : t('Preview', 'ကြိုကြည့်ရန်')} ({pending.length})</Button>
        {preview && <Button disabled={!pending.length || !!invalid} onClick={() => save(true)}>{t('Publish', 'ထုတ်ပြန်ရန်')}</Button>}
      </div>
    </div>
    <div className="app-text-tools flex flex-wrap items-center gap-2">
      {!preview && <>
        <input className={field + ' min-w-40 flex-1'} type="search" placeholder={t('Search text or key', 'စာသား သို့မဟုတ် key ရှာရန်')} value={search} onChange={e => { setSearch(e.target.value); setPage(0); }}/>
        <select aria-label={t('Section', 'ကဏ္ဍ')} className={field} value={group} onChange={e => { setGroup(e.target.value); setPage(0); }}>
          <option value="">{t('All text', 'အားလုံး')}</option><option value="edited">{t('Customized', 'ပြင်ထားသောစာများ')}</option>
          <option value="home_tab_">{t('Bottom tabs', 'အောက်ခြေ တက်ဘ်များ')}</option>
          {[...new Set(keys.map(k => k.split('_')[0] + '_'))].sort().filter(prefix => keys.some(k => k.startsWith(prefix))).map(prefix => <option key={prefix} value={prefix}>{prefix.slice(0, -1)}</option>)}
        </select>
      </>}
      <select className={field + ' max-w-full'} value="" aria-label="History" onChange={e => {
        const id = e.target.value;
        if (id && confirmReplace()) void run(async () => review(toDraft(defaults, id === 'live' ? live : await api<Copy>(endpoint + '/' + id))));
      }}>
        <option value="">{t('Restore version', 'မူဟောင်းပြန်ယူရန်')}</option>
        <option value="live">{t('Published', 'ထုတ်ပြန်ပြီး')} v{liveVersion}</option>
        {history.map(h => <option key={h.version} value={h.version}>v{h.version} · {h.published ? t('Published','ထုတ်ပြန်ပြီး') : t('Draft','မူကြမ်း')} · {new Date(h.createdAt).toLocaleString()}</option>)}
      </select>
      <Button variant="ghost" onClick={() => run(exportFile)}>Excel ↓</Button>
      <label className={field + ' relative cursor-pointer focus-within:outline-2'}><Upload size={15}/> Excel
        <input type="file" className="absolute inset-0 w-full opacity-0" accept=".xlsx" aria-label="Import Excel" onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file && confirmReplace()) void run(() => importFile(file));
        }}/>
      </label>
      <Button variant="ghost" onClick={() => { if (confirmReplace()) void run(load); }}>{t('Reload', 'ပြန်ဖွင့်ရန်')}</Button>
    </div>
    {!preview && <p className="text-sm leading-6 text-slate-600">{t(
      'One unified text per key controls what learners see in English, Myanmar, or mixed wording. Keep placeholders such as %1$s intact, save a draft, and preview all changes before publishing.',
      'key တစ်ခုချင်းစီအတွက် စာသားတစ်ခုတည်းဖြင့် English၊ မြန်မာ သို့မဟုတ် ရောစပ်စာသားများကို ထိန်းချုပ်နိုင်ပါသည်။ %1$s ကဲ့သို့ အမှတ်အသားများကို ချန်ထားပြီး မထုတ်ပြန်မီ ကြိုကြည့်ပါ။',
    )}</p>}
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {invalid && <p role="alert" className="text-rose-700">{invalid.key} · {t('Enter text under 2,001 characters and keep all % placeholders.', 'စာလုံး ၂၀၀၀ အတွင်း ရေးပြီး % အမှတ်အသားများ မပြောင်းပါနှင့်။')}</p>}
    <div className="divide-y divide-line rounded-xl border border-line bg-card">
      <div className="flex items-center justify-between gap-2 p-3 text-sm">
        <span>{filtered.length} {t('entries', 'ခု')}</span>
        <div className="flex items-center gap-3"><Button size="sm" variant="outline" disabled={!index} onClick={() => setPage(index - 1)}>←</Button>{index + 1} / {last + 1}<Button size="sm" variant="outline" disabled={index >= last} onClick={() => setPage(index + 1)}>→</Button></div>
      </div>
      {filtered.slice(index * pageSize, (index + 1) * pageSize).map(key => {
        const text = draftValue(key);
        const defaultEn = defaults[key]!.en;
        const defaultMy = defaults[key]!.my;
        const before = liveValue(key);
        return <div key={key} className="space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={key} className="break-all text-sm font-semibold text-slate-600">{key} {text !== before && <span className="text-primary"> · {t('Changed', 'ပြင်ထားသည်')}</span>}</label>
            {!preview && <div className="flex flex-wrap items-center gap-1">
              {defaultMy !== defaultEn && text !== defaultMy && <Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, [key]: defaultMy })}>{t('Use မြန်မာ', 'မြန်မာ မူလ')}</Button>}
              {text !== defaultEn && <Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, [key]: defaultEn })}><RotateCcw size={14}/>{t('Default (EN)', 'English မူလ')}</Button>}
            </div>}
          </div>
          {preview ? <div className="whitespace-pre-wrap break-words leading-8">{before !== text && <del className="block text-slate-500">{before}</del>}{text}</div>
            : <>
              <textarea id={key} value={text} rows={Math.min(8, Math.max(2, Math.ceil(text.length / 72)))} className={field + ' w-full leading-7'} onChange={e => setDraft({ ...draft, [key]: e.target.value })}/>
              <div className="space-y-0.5 text-xs text-slate-500">
                <p className="break-words"><span className="font-semibold">EN:</span> {defaultEn}</p>
                {defaultMy !== defaultEn && <p className="break-words" lang="my"><span className="font-semibold">MY:</span> {defaultMy}</p>}
              </div>
            </>}
        </div>;
      })}
    </div>
  </fieldset>;
}
