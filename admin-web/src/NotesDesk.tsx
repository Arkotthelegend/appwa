import { useEffect, useRef, useState } from 'react';
import { BookOpen, ImagePlus, Plus, Trash2 } from 'lucide-react';
import { api, message } from './api';
import { useI18n } from './i18n';
import { Button } from './components/ui/button';

const subjects = {
  my: ['Myanmar', 'မြန်မာစာ', ['poetry', 'prose', 'play', 'figures']],
  phy: ['Physics', 'ရူပဗေဒ', ['definitions', 'formulas']],
  chem: ['Chemistry', 'ဓာတုဗေဒ', ['definitions']],
  eco: ['Economics', 'ဘောဂဗေဒ', ['definitions']],
  en: ['English', 'အင်္ဂလိပ်စာ', ['dialogues', 'qa']],
} as const;
type Subject = keyof typeof subjects;
const sections = {
  poetry: ['Poetry', 'ကဗျာ'], prose: ['Prose', 'စကားပြေ'], play: ['Drama', 'ပြဇာတ်'],
  figures: ['Figures of speech', 'အလင်္ကာ'], definitions: ['Definitions', 'အဓိပ္ပာယ်များ'],
  formulas: ['Formulas', 'ပုံသေနည်းများ'], dialogues: ['Dialogues', 'စကားပြော'], qa: ['Q&A', 'အမေးအဖြေ'],
};
type Section = keyof typeof sections;
type Status = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
type Summary = { id: string; version: number; title: string; group: string; status: Status };
type Picture = { data: string; caption: string };
type Note = {
  title: string; group: string; items: { q: string; a: string }[];
  noteBlocks: { type: string; text: string }[]; pictures: Picture[];
};
type Detail = Summary & { working: Note };
const endpoint = '/admin/notes';
const grades = ['G10', 'G11', 'G12'];
const subjectOf = (group: string) => (group.split('/').length === 2 ? 'my' : group.split('/')[1]) as Subject;
const sectionOf = (group: string) => group.split('/').at(-1) as Section;
const groupOf = (grade: string, subject: Subject, section: string) =>
  [grade, ...(subject === 'my' ? [] : [subject]), section].join('/');
const pageSize = 6;

export default function NotesDesk({ canWrite, onDirtyChange }: {
  canWrite: boolean; onDirtyChange: (dirty: boolean) => void;
}) {
  const { lang } = useI18n();
  const t = (en: string, my: string) => lang === 'en' ? en : my;
  const label = (pair: readonly unknown[]) => String(pair[lang === 'en' ? 0 : 1]);
  const statusName = { DRAFT: t('Draft', 'မူကြမ်း'), PUBLISHED: t('Published', 'ထုတ်ပြန်ပြီး'), ARCHIVED: t('Archived', 'သိမ်းထားသည်') };
  const [rows, setRows] = useState<Summary[]>([]);
  const [subject, setSubject] = useState<Subject>('my');
  const [grade, setGrade] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Detail>();
  const [note, setNote] = useState<Note>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [page, setPage] = useState(0);
  const [find, setFind] = useState('');
  const [editingIndex, setEditingIndex] = useState<number>();
  const [preview, setPreview] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const dirty = !!note && note !== selected?.working;
  const canLeave = () => !dirty || confirm(t('Discard unsaved edits?', 'မသိမ်းရသေးသော ပြင်ဆင်ချက်များကို ဖျက်မလား။'));
  useEffect(() => {
    onDirtyChange(dirty);
    const warn = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); onDirtyChange(false); };
  }, [dirty, onDirtyChange]);

  function show(detail?: Detail) {
    setEditingIndex(undefined);
    setSelected(detail);
    setNote(detail?.working);
    setFind('');
    setPage(0);
    setPreview(false);
    setError('');
    setNotice('');
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    void api<Summary[]>(endpoint, { signal }).then(async entries => {
      if (signal.aborted) return;
      setRows(entries);
      const first = entries.find(r => subjectOf(r.group) === 'my');
      if (first) {
        const detail = await api<Detail>(endpoint + '/' + first.id, { signal });
        if (!signal.aborted) show(detail);
      }
    }).catch(e => { if (!signal.aborted) setError(message(e)); })
      .finally(() => { if (!signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, []);

  const visible = rows.filter(r => subjectOf(r.group) === subject && r.group.startsWith(grade) &&
    [r.title, ...sections[sectionOf(r.group)], statusName[r.status]].join(' ').toLowerCase().includes(search.toLowerCase().trim()));
  const entries = note?.items.map((item, index) => ({ ...item, index }))
    .filter(({ q, a, index }) => index === editingIndex || (q + ' ' + a).toLowerCase().includes(find.trim().toLowerCase())) ?? [];
  const last = Math.max(0, Math.ceil(entries.length / pageSize) - 1);
  const current = Math.min(page, last);
  const change = (patch: Partial<Note>) => { if (note) setNote({ ...note, ...patch }); setNotice(''); };
  const target = note ? subjectOf(note.group) : subject;
  const level = note?.group.slice(0, 3) ?? 'G10';
  const type = note ? sectionOf(note.group) : subjects[subject][2][0];
  const create = () => {
    if (!canLeave()) return;
    show();
    setNote({ group: groupOf(grade || 'G10', subject, subjects[subject][2][0]), title: '', noteBlocks: [], items: [], pictures: [] });
  };
  function save(status: Status) {
    if (!note) return;
    const working = { ...note, noteBlocks: note.noteBlocks.filter(b => b.text.trim()) };
    const badCard = working.items.findIndex(i => !i.q.trim() || !i.a.trim());
    if (!working.title.trim() || !(working.items.length || working.noteBlocks.length || working.pictures.length))
      return setError(t('Enter a title and add a card, text or picture.', 'ခေါင်းစဉ်နှင့် စာသား၊ ကတ် သို့မဟုတ် ပုံတစ်ခု ထည့်ပါ။'));
    if (badCard >= 0) return setError(t('Complete both sides of card ', 'ကတ်နှစ်ဖက်လုံး ဖြည့်ပါ ') + (badCard + 1));
    if (working.noteBlocks.length > 200 || working.noteBlocks.some(b => b.text.length > 4000))
      return setError(t('Use up to 200 lines of 4,000 characters each.', 'စာကြောင်း ၂၀၀ အထိ တစ်ကြောင်းလျှင် စာလုံး ၄၀၀၀ အထိ ရေးပါ။'));
    if (working.pictures.some(p => !p.caption.trim())) return setError(t('Describe each picture.', 'ပုံတိုင်းအတွက် ရှင်းလင်းချက် ထည့်ပါ။'));
    if (status === 'ARCHIVED' && !confirm(t('Remove this topic from learner devices on their next sync?', 'နောက်တစ်ကြိမ် ချိန်ကိုက်ချိန်မှာ သင်ယူသူများထံမှ ဒီအခန်းကို ဖယ်မလား။'))) return;
    if (status === 'PUBLISHED' && !confirm(t('Publish this topic to learners?', 'သင်ယူသူများထံ ထုတ်ပြန်မလား။'))) return;
    void run(async () => {
      const detail = await api<Detail>(endpoint, { method: 'POST', body: {
        id: selected?.id, version: selected?.version ?? 0, status, note: working,
      } });
      const { working: _, ...summary } = detail;
      setRows(old => selected ? old.map(r => r.id === selected.id ? summary : r) : [...old, summary]);
      setSubject(target);
      setGrade(level);
      setSearch('');
      show(detail);
      setNotice(t('Saved', 'သိမ်းပြီးပါပြီ') + ' · ' + statusName[status]);
    });
  }
  function addImage(image: File) {
    if (!note) return;
    if (image.size > 1048576 || !['image/png','image/jpeg','image/webp'].includes(image.type))
      return setError(t('Choose PNG, JPEG or WebP up to 1 MiB.', '၁ MiB အထိ PNG၊ JPEG သို့မဟုတ် WebP ရွေးပါ။'));
    const reader = new FileReader();
    setBusy(true);
    reader.onload = () => change({ pictures: [...note.pictures, { data: String(reader.result), caption: '' }] });
    reader.onerror = () => setError(t('Cannot read the image.', 'ပုံဖတ်မရပါ။'));
    reader.onloadend = () => setBusy(false);
    reader.readAsDataURL(image);
  }
  return <fieldset disabled={busy} className="notes-desk text-ink">
    <div className="flex flex-wrap gap-2 pb-4">
      {(Object.keys(subjects) as Subject[]).map(s => <Button key={s} aria-pressed={subject === s}
        variant={subject === s ? 'default' : 'outline'} onClick={() => {
          if (s === subject || !canLeave()) return;
          setSubject(s); setSearch(''); setGrade(''); show();
        }}>{label(subjects[s])}</Button>)}
    </div>
    {error && <p className="mb-3 text-rose-700" role="alert">{error}</p>}
    <div className="notes-columns">
      <aside className="min-w-0">
        <div className="flex items-center justify-between gap-2">
          <strong>{subject === 'my' ? t('Myanmar · ခက်ဆစ်', 'မြန်မာစာ · ခက်ဆစ်') : label(subjects[subject])} · {visible.length}</strong>
          {canWrite && <Button size="sm" onClick={create}><Plus size={16}/>{t('New note', 'မှတ်စုအသစ်')}</Button>}
        </div>
        <div className="my-3 grid grid-cols-[1fr_auto] gap-2">
          <input type="search" placeholder={t('Title or section', 'ခေါင်းစဉ် သို့မဟုတ် ကဏ္ဍ')} value={search} onChange={e => setSearch(e.target.value)}/>
          <select aria-label={t('Filter grade', 'အတန်းစစ်ရန်')} value={grade} onChange={e => setGrade(e.target.value)}>
            <option value="">{t('All grades', 'အတန်းအားလုံး')}</option>{grades.map(g => <option key={g}>{g}</option>)}
          </select>
        </div>
        <div className="notes-index divide-y divide-line">
          {visible.map(row => <button key={row.id} className="block w-full px-3 py-3 text-left" aria-current={selected?.id === row.id}
            onClick={() => { if (canLeave()) void run(async () => show(await api<Detail>(endpoint + '/' + row.id))); }}>
            <span className="block break-words font-medium leading-7">{row.title}</span>
            <span className="text-xs text-slate-600">{row.group.slice(0,3)} · {label(sections[sectionOf(row.group)])} · {statusName[row.status]}</span>
          </button>)}
          {!visible.length && !busy && <p>{t('No matching topics', 'အခန်းမတွေ့ပါ')}</p>}
        </div>
      </aside>
      <div className="min-w-0 rounded-xl border border-line bg-card p-4 sm:p-5">
        {!note ? <div className="grid min-h-52 place-content-center justify-items-center gap-3 text-slate-600"><BookOpen size={32}/>
          {busy ? t('Loading…','ဖွင့်နေသည်…') : t('Choose a topic or create a note.', 'အခန်းရွေးပါ သို့မဟုတ် မှတ်စုအသစ် ဖန်တီးပါ။')}</div> :
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-slate-600" role="status">{notice || (dirty ? t('Unsaved', 'မသိမ်းရသေးပါ') : selected && statusName[selected.status])}</span>
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" onClick={() => setPreview(!preview)}>{preview ? t('Edit','ပြင်ရန်') : t('Preview','ကြိုကြည့်ရန်')}</Button>
                {canWrite && <>
                  <Button variant="outline" disabled={!dirty} onClick={() => save('DRAFT')}>{t('Save draft', 'မူကြမ်းသိမ်းရန်')}</Button>
                  <Button disabled={!dirty && selected?.status === 'PUBLISHED'} onClick={() => save('PUBLISHED')}>{t('Publish', 'ထုတ်ပြန်ရန်')}</Button>
                </>}
              </div>
            </div>
            {preview ? <article className="space-y-4 break-words leading-8">
              <p>{label(subjects[target])} · {level} · {label(sections[type])}</p>
              <h2 className="text-2xl font-bold">{note.title}</h2>
              {note.pictures.map((p,i) => <figure key={i}><img className="max-h-96" src={p.data} alt={p.caption}/><figcaption>{p.caption}</figcaption></figure>)}
              {note.noteBlocks.map((b,i) => <p key={i} className="whitespace-pre-wrap">{b.text}</p>)}
              {note.items.map((item,i) => <details key={i} className="border-t border-line py-2"><summary className="cursor-pointer">{i+1}. {item.q}</summary><p className="whitespace-pre-wrap">{item.a}</p></details>)}
            </article> : <fieldset disabled={!canWrite} className="space-y-4">
              <label>{t('Topic title', 'အခန်းခေါင်းစဉ်')}<input maxLength={200} value={note.title} onChange={e => change({ title: e.target.value })}/></label>
              <div className="grid grid-cols-2 gap-3">
                <label>{t('Grade', 'အတန်း')}<select value={level} onChange={e => change({ group: groupOf(e.target.value,target,type) })}>{grades.map(g => <option key={g}>{g}</option>)}</select></label>
                <label>{t('Section','ကဏ္ဍ')}<select value={type} onChange={e => change({ group: groupOf(level,target,e.target.value) })}>
                  {subjects[target][2].map(s => <option key={s} value={s}>{label(sections[s])}</option>)}
                </select></label>
              </div>
              <label>{type === 'dialogues' ? t('Dialogue · one turn per line','စကားပြော · တစ်ကြောင်းစီရေးပါ') : t('Reading note','ဖတ်ရန် မှတ်စု')}
                <textarea rows={note.noteBlocks.length ? 6 : 3} value={note.noteBlocks.map(b => b.text).join('\n')}
                  onChange={e => change({ noteBlocks: e.target.value.split('\n').map(text => ({ type: 'paragraph', text })) })}/>
              </label>
              {note.pictures.map((p,i) => <div key={i} className="flex flex-wrap items-center gap-3">
                <img className="h-20 w-24 object-contain" src={p.data} alt={p.caption}/>
                <label className="flex-1">{t('Picture caption', 'ပုံရှင်းလင်းချက်')}<input maxLength={240} value={p.caption} onChange={e =>
                  change({ pictures: note.pictures.map((pic,j) => j === i ? { ...pic, caption: e.target.value } : pic) })}/></label>
                <Button variant="destructive" aria-label={t('Remove picture','ပုံဖယ်ရန်')} onClick={() => change({ pictures: note.pictures.filter((_,j) => i !== j) })}><Trash2 size={16}/></Button>
              </div>)}
              <div className="flex flex-wrap items-center gap-2">
                <input type="file" ref={file} style={{display:'none'}} accept="image/png,image/jpeg,image/webp" onChange={e => {
                  const image = e.target.files?.[0]; if (image) addImage(image); e.target.value = '';
                }}/>
                <Button variant="outline" disabled={note.pictures.length >= 3} onClick={() => file.current?.click()}><ImagePlus size={16}/>{t('Add image','ပုံထည့်ရန်')}</Button>
                <small className="text-slate-600">{note.pictures.length}/3 · PNG, JPEG, WebP · 1 MiB</small>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
                <strong>{subject === 'my' && type !== 'figures' ? t('Vocabulary · ခက်ဆစ်','ခက်ဆစ်') : t('Study cards','လေ့လာရန်ကတ်များ')} ({note.items.length})</strong>
                <Button variant="outline" disabled={note.items.length >= 300} onClick={() => {
                  setFind(''); setPage(Math.floor(note.items.length / pageSize)); change({ items: [...note.items, { q: '', a: '' }] });
                }}><Plus size={16}/>{t('Add card', 'ကတ်ထည့်ရန်')}</Button>
              </div>
              {note.items.length > pageSize && <div className="flex items-center gap-2">
                <input type="search" placeholder={t('Find a word or answer', 'ဝေါဟာရ သို့မဟုတ် အဖြေ ရှာရန်')} value={find}
                  onChange={e => { setEditingIndex(undefined); setFind(e.target.value); setPage(0); }}/>
                <Button variant="ghost" disabled={!current} onClick={() => setPage(current-1)}>←</Button>
                {current+1}/{last+1}
                <Button variant="ghost" disabled={current === last} onClick={() => setPage(current+1)}>→</Button>
              </div>}
              {entries.slice(current*pageSize,(current+1)*pageSize).map(({index}) => <div className="notes-card" key={index}>
                {(['q','a'] as const).map(side => <label key={side}>{side === 'q' ? (index+1) + '. ' + t('Term or prompt', 'စကားလုံး သို့မဟုတ် မေးခွန်း') : t('Meaning or answer','အဓိပ္ပာယ် သို့မဟုတ် အဖြေ')}
                  <textarea rows={3} onFocus={() => setEditingIndex(index)} maxLength={4000} value={note.items[index]![side]} onChange={e => change({
                    items: note.items.map((item,i) => i === index ? { ...item, [side]: e.target.value } : item),
                  })}/></label>)}
                <Button size="sm" variant="ghost" aria-label={t('Remove card','ကတ်ဖယ်ရန်')} onClick={() => change({ items: note.items.filter((_,i) => i !== index) })}><Trash2 size={16}/></Button>
              </div>)}
              {selected && selected.status !== 'ARCHIVED' && <Button variant="destructive" disabled={dirty} onClick={() => save('ARCHIVED')}>{t('Archive topic','အခန်းကို သိမ်းထားရန်')}</Button>}
            </fieldset>}
          </>}
      </div>
    </div>
  </fieldset>;
}
