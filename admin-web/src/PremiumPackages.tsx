import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, message, premiumPackageImage, type Subject } from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

type Scope = 'ALL' | 'SUBJECT' | 'PACK';
export type Product = {
  id: string; sku: string; name: string; descriptionMm: string; descriptionEn: string;
  scope: Scope; scopeKey: string | null; priceMmk: number; durationDays: number | null;
  sortOrder?: number; isActive: boolean; version: number; hasImage?: boolean;
};
type Draft = {
  sku: string; name: string; price: string; days: string; sortOrder: string; scope: Scope; scopeKey: string;
  descriptionMm: string; descriptionEn: string; isActive: boolean;
};
const blank: Draft = {
  sku: '', name: '', price: '', days: '', sortOrder: '100', scope: 'ALL', scopeKey: '', descriptionMm: '', descriptionEn: '', isActive: false,
};
const copy = {
  en: {
    title: 'Premium packages', create: 'New package', empty: 'No packages yet. Create one to get started.',
    edit: 'Edit', duplicate: 'Use as template', active: 'Visible', inactive: 'Hidden',
    newTitle: 'New package', editTitle: 'Edit package', templates: 'Duration templates', forever: 'No expiry',
    duration: 'Duration in days', expiryHint: 'Leave blank for no expiry.', name: 'Package name', sku: 'Package code',
    price: 'Price (MMK)', scope: 'Access', all: 'Full Premium', subject: 'Subject', pack: 'Question pack',
    pickSubject: 'Choose a subject', packCode: 'Question pack code', my: 'Description (Myanmar)', en: 'Description (English)',
    image: 'Cover image (optional)', imageHint: 'PNG, JPEG or WebP, up to 1 MB. Keep price and terms in the text fields.',
    remove: 'Remove cover', restore: 'Keep saved cover', imageUnavailable: 'The cover could not load. Try reopening the editor.',
    invalidImage: 'Choose a PNG, JPEG or WebP image up to 1 MB.', preview: 'Learner preview', placeholder: 'Package name',
    publish: 'Show to learners', save: 'Save package', saving: 'Saving…', saved: 'Package saved.',
    cancel: 'Cancel', discard: 'Discard unsaved package changes?', loading: 'Loading packages…',
    webOnly: 'Subject and question pack offers appear on the payment website. Android shows full Premium packages.',
    sortOrder: 'Display order', sortOrderHint: 'Lower numbers appear first (e.g. 10, 20, 30).',
    moveUp: 'Move up', moveDown: 'Move down', reordered: 'Package order updated.',
    days: (value: string) => value + ' days',
  },
  my: {
    title: 'Premium အစီအစဉ်များ', create: 'အစီအစဉ်အသစ်', empty: 'အစီအစဉ် မရှိသေးပါ။ အသစ်တစ်ခု ဖန်တီးပါ။',
    edit: 'ပြင်ရန်', duplicate: 'ပုံစံအဖြစ် သုံးရန်', active: 'ပြထားသည်', inactive: 'ဖျောက်ထားသည်',
    newTitle: 'အစီအစဉ်အသစ်', editTitle: 'အစီအစဉ် ပြင်ရန်', templates: 'သက်တမ်းပုံစံများ', forever: 'သက်တမ်းမကုန်',
    duration: 'အသုံးပြုနိုင်သည့် ရက်', expiryHint: 'သက်တမ်းမကုန်ပါက ချန်ထားပါ။', name: 'အစီအစဉ်အမည်', sku: 'အစီအစဉ်ကုဒ်',
    price: 'ဈေးနှုန်း (ကျပ်)', scope: 'အသုံးပြုခွင့်', all: 'Premium အားလုံး', subject: 'ဘာသာရပ်', pack: 'မေးခွန်းအစု',
    pickSubject: 'ဘာသာရပ် ရွေးပါ', packCode: 'မေးခွန်းအစု ကုဒ်', my: 'ဖော်ပြချက် (မြန်မာ)', en: 'ဖော်ပြချက် (အင်္ဂလိပ်)',
    image: 'မျက်နှာဖုံးပုံ (ထည့်လိုပါက)', imageHint: 'PNG၊ JPEG သို့မဟုတ် WebP၊ 1 MB အထိ။ ဈေးနှုန်းနဲ့ စည်းကမ်းချက်တွေကို စာသားနဲ့ ရေးပါ။',
    remove: 'ပုံဖယ်ရန်', restore: 'သိမ်းထားသည့်ပုံ ပြန်သုံးရန်', imageUnavailable: 'ပုံကို ဖွင့်မရပါ။ အစီအစဉ်ကို ပြန်ဖွင့်ကြည့်ပါ။',
    invalidImage: '1 MB အထိ PNG၊ JPEG သို့မဟုတ် WebP ပုံ ရွေးပါ။', preview: 'သင်ယူသူ မြင်မည့်ပုံစံ', placeholder: 'အစီအစဉ်အမည်',
    publish: 'သင်ယူသူများကို ပြရန်', save: 'အစီအစဉ် သိမ်းရန်', saving: 'သိမ်းနေပါသည်…', saved: 'အစီအစဉ် သိမ်းပြီးပါပြီ။',
    cancel: 'မလုပ်တော့ပါ', discard: 'မသိမ်းရသေးတဲ့ ပြောင်းလဲမှုတွေကို ပယ်မလား။', loading: 'အစီအစဉ်များ ဖွင့်နေပါသည်…',
    webOnly: 'ဘာသာရပ်နဲ့ မေးခွန်းအစု အစီအစဉ်တွေကို ငွေပေးချေမှု ဝက်ဘ်ဆိုက်မှာ ပြပါတယ်။ Android မှာ Premium အားလုံး အစီအစဉ်တွေကို ပြပါတယ်။',
    sortOrder: 'ပြသမည့် အစီအစဉ်', sortOrderHint: 'ငယ်သောနံပါတ်က အရင်ပေါ်မည် (ဥပမာ 10, 20, 30)။',
    moveUp: 'အပေါ်ရွှေ့ရန်', moveDown: 'အောက်ရွှေ့ရန်', reordered: 'အစီအစဉ် ပြောင်းပြီးပါပြီ။',
    days: (value: string) => value + ' ရက်',
  },
} as const;

type Editor = { original?: Product; template?: Product; initial: Draft };

function fromProduct(product: Product): Draft {
  return {
    sku: product.sku, name: product.name, price: String(product.priceMmk), days: String(product.durationDays ?? ''),
    sortOrder: String(product.sortOrder ?? 100),
    scope: product.scope, scopeKey: product.scopeKey ?? '', descriptionMm: product.descriptionMm,
    descriptionEn: product.descriptionEn, isActive: product.isActive,
  };
}

export function PremiumPackages({ rows, subjects, onSave, onReorder }: {
  rows?: Product[]; subjects: Subject[]; onSave: (product: Product) => void; onReorder: (products: Product[]) => void;
}) {
  const { lang, localize } = useI18n();
  const t = copy[lang];
  const number = new Intl.NumberFormat(lang === 'my' ? 'my-MM' : 'en');
  const price = (value: number) => number.format(value) + (lang === 'my' ? ' ကျပ်' : ' MMK');
  const [editor, setEditor] = useState<Editor>();
  const [draft, setDraft] = useState(blank);
  const [file, setFile] = useState<File>();
  const [storedImage, setStoredImage] = useState<Blob>();
  const [remove, setRemove] = useState(false);
  const [preview, setPreview] = useState<string>();
  const [imageError, setImageError] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<'saved' | 'reordered' | null>(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const source = editor?.original ?? editor?.template;
  const dirty = !!editor && (JSON.stringify(draft) !== JSON.stringify(editor.initial) || !!file || remove);

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (!source?.hasImage) return;
    const controller = new AbortController();
    void premiumPackageImage(source.id, controller.signal).then((blob) => {
      if (!controller.signal.aborted) setStoredImage(blob);
    }).catch(() => { if (!controller.signal.aborted) setCoverFailed(true); });
    return () => controller.abort();
  }, [editor, source]);

  useEffect(() => {
    const image = file ?? (!remove ? storedImage : undefined);
    if (!image) { setPreview(undefined); return; }
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, storedImage, remove]);

  useEffect(() => { if (editor) heading.current?.focus(); }, [editor]);

  function open(row?: Product, duplicate = false) {
    if (dirty && !window.confirm(t.discard)) return;
    const suggestedOrder = rows?.length
      ? Math.min(9990, Math.max(...rows.map((item) => item.sortOrder ?? 100)) + 10)
      : 10;
    const initial = row ? fromProduct(row) : { ...blank, sortOrder: String(suggestedOrder) };
    const values = duplicate ? { ...initial, sku: '', sortOrder: String(suggestedOrder), isActive: false } : initial;
    setEditor({ original: duplicate ? undefined : row, template: duplicate ? row : undefined, initial: values });
    setDraft(values); setFile(undefined); setStoredImage(undefined); setRemove(false);
    if (uploadInput.current) uploadInput.current.value = '';
    setCoverFailed(false); setImageError(false); setError(''); setNotice(null);
  }

  async function movePackage(index: number, delta: -1 | 1) {
    if (!rows || busy) return;
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    setBusy(true); setError(''); setNotice(null);
    try {
      const updated = await api<Product[]>('/admin/products/reorder', {
        method: 'POST',
        body: { orderedIds: next.map((item) => item.id) },
      });
      onReorder(updated);
      setNotice('reordered');
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  const change = <K extends keyof Draft>(field: K, value: Draft[K]) => setDraft((previous) => ({ ...previous, [field]: value }));

  function close() {
    setEditor(undefined);
    setStoredImage(undefined);
    setFile(undefined);
    setRemove(false);
    createButton.current?.focus();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || busy) return;
    if (imageError) {
      const input = event.currentTarget.elements.namedItem('image');
      if (input instanceof HTMLElement) input.focus();
      return;
    }
    setBusy(true); setError(''); setNotice(null);
    try {
      const original = editor.original;
      const fields = {
        sku: draft.sku.trim(), name: draft.name.trim(), priceMmk: Number(draft.price),
        durationDays: draft.days ? Number(draft.days) : null,
        sortOrder: draft.sortOrder.trim() === '' ? 100 : Number(draft.sortOrder),
        scope: draft.scope,
        scopeKey: draft.scope === 'ALL' ? null : draft.scopeKey.trim(),
        descriptionMm: draft.descriptionMm.trim(), descriptionEn: draft.descriptionEn.trim(), isActive: draft.isActive,
        ...(original && { version: original.version, ...(remove && { removeImage: true }) }),
      };
      const inherited = !file && !remove && editor.template?.hasImage
        ? storedImage ?? await premiumPackageImage(editor.template.id) : undefined;
      const cover = file ?? inherited;
      let body: unknown = fields;
      if (cover) {
        const form = new FormData();
        form.set('details', JSON.stringify(fields));
        form.set('image', cover, file?.name ?? 'cover.webp');
        body = form;
      }
      const saved = await api<Product>('/admin/products' + (original ? '/' + original.id : ''), {
        method: original ? 'PATCH' : 'POST', body,
      });
      onSave(saved); setNotice('saved'); close();
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  return <section className="register stack" aria-labelledby="premium-packages-title">
    <div className="section-head package-heading">
      <h3 id="premium-packages-title">{t.title}</h3>
      <Button ref={createButton} type="button" disabled={busy} onClick={() => open()}>{t.create}</Button>
    </div>
    {notice && <p role="status" className="notice">{notice === 'reordered' ? t.reordered : t.saved}</p>}
    {error && !editor && <p role="alert" className="error">{localize(error)}</p>}
    {!rows && <p role="status">{t.loading}</p>}
    {rows?.length === 0 && !editor && <p>{t.empty}</p>}
    {!!rows?.length && <ul className="package-list">{rows.map((row, index) => <li key={row.id}>
      <div>
        <strong>{row.name}</strong>
        <span>#{row.sortOrder ?? 100} · {row.durationDays ? t.days(number.format(row.durationDays)) : t.forever} · {price(row.priceMmk)} · {row.isActive ? t.active : t.inactive}</span>
      </div>
      <div className="actions">
        <Button type="button" variant="outline" size="sm" disabled={busy || index === 0}
          aria-label={t.moveUp + ' ' + row.name} onClick={() => void movePackage(index, -1)}>↑</Button>
        <Button type="button" variant="outline" size="sm" disabled={busy || index === rows.length - 1}
          aria-label={t.moveDown + ' ' + row.name} onClick={() => void movePackage(index, 1)}>↓</Button>
        <Button type="button" variant="outline" disabled={busy} aria-label={t.edit + ' ' + row.name} onClick={() => open(row)}>{t.edit}</Button>
        <Button type="button" variant="outline" disabled={busy} aria-label={t.duplicate + ' ' + row.name}
          onClick={() => open(row, true)}>{t.duplicate}</Button>
      </div>
    </li>)}</ul>}
    {editor && <form onSubmit={(event) => void save(event)} className="stack package-editor" autoComplete="off">
      <h4 ref={heading} tabIndex={-1}>{editor.original ? t.editTitle : t.newTitle}</h4>
      {!editor.original && <fieldset className="package-templates" disabled={busy}>
        <legend>{t.templates}</legend>
        <div className="actions">{['7', '30', '90', ''].map((days) =>
          <Button type="button" variant="outline" key={days} aria-pressed={draft.days === days}
            onClick={() => change('days', days)}>{days ? t.days(number.format(Number(days))) : t.forever}</Button>)}</div>
      </fieldset>}
      <div className="package-workspace">
        <fieldset disabled={busy} className="stack package-fields">
          <div className="payment-detail">
            <label>{t.name}<input name="name" value={draft.name} onChange={(e) => change('name', e.target.value)} maxLength={120} required /></label>
            <label>{t.sku}<input name="sku" value={draft.sku} onChange={(e) => change('sku', e.target.value.toUpperCase())}
              spellCheck={false} pattern="[A-Z0-9_]{2,48}" required /></label>
            <label>{t.price}<input name="price" value={draft.price} onChange={(e) => change('price', e.target.value)}
              type="number" min="1" max="100000000" required /></label>
            <label>{t.duration}<input name="days" value={draft.days} onChange={(e) => change('days', e.target.value)}
              type="number" min="1" max="3650" aria-describedby="package-duration-help" /><small id="package-duration-help">{t.expiryHint}</small></label>
            <label>{t.sortOrder}<input name="sortOrder" value={draft.sortOrder} onChange={(e) => change('sortOrder', e.target.value)}
              type="number" min="0" max="9999" aria-describedby="package-order-help" required /><small id="package-order-help">{t.sortOrderHint}</small></label>
            {(editor.original?.scope && editor.original.scope !== 'ALL') && <>
              <label>{t.scope}<select name="scope" value={draft.scope} onChange={(e) => {
                setDraft({ ...draft, scope: e.target.value as Scope, scopeKey: '' });
              }}><option value="ALL">{t.all}</option><option value="SUBJECT">{t.subject}</option><option value="PACK">{t.pack}</option></select></label>
              {draft.scope === 'SUBJECT' && <label>{t.subject}<select name="scopeKey" value={draft.scopeKey}
                onChange={(e) => change('scopeKey', e.target.value)} required>
                <option value="">{t.pickSubject}</option>{subjects.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
              </select></label>}
              {draft.scope === 'PACK' && <label>{t.packCode}<input name="scopeKey" value={draft.scopeKey}
                onChange={(e) => change('scopeKey', e.target.value.toUpperCase())} spellCheck={false} pattern="[A-Z0-9_]{2,48}" required /></label>}
            </>}
          </div>
          {draft.scope !== 'ALL' && <small>{t.webOnly}</small>}
          <label>{t.my}<textarea name="descriptionMm" rows={3} value={draft.descriptionMm}
            onChange={(e) => change('descriptionMm', e.target.value)} maxLength={1000} required /></label>
          <label>{t.en}<textarea name="descriptionEn" rows={3} value={draft.descriptionEn}
            onChange={(e) => change('descriptionEn', e.target.value)} maxLength={1000} required /></label>
          <label>{t.image}<input ref={uploadInput} name="image" type="file" accept="image/png,image/jpeg,image/webp"
            aria-invalid={Boolean(imageError)} aria-describedby="package-image-help" onChange={(e) => {
              const upload = e.target.files?.[0];
              if (!upload) { setFile(undefined); setImageError(false); return; }
              if (upload.size > 1048576 || !['image/png', 'image/jpeg', 'image/webp'].includes(upload.type)) {
                setImageError(true); return;
              }
              setFile(upload); setRemove(false); setImageError(false);
            }} /><small id="package-image-help">{t.imageHint}</small></label>
          {imageError && <p role="alert" className="error">{t.invalidImage}</p>}
          {coverFailed && !file && !remove && <p role="status">{t.imageUnavailable}</p>}
          {(file || source?.hasImage || imageError) && <div className="actions">
            {remove ? <Button type="button" variant="outline" onClick={() => setRemove(false)}>{t.restore}</Button> :
              <Button type="button" variant="outline" onClick={() => {
                if (uploadInput.current) uploadInput.current.value = '';
                setFile(undefined); setRemove(Boolean(source?.hasImage)); setImageError(false);
              }}>{t.remove}</Button>}
          </div>}
          <label className="check"><input name="active" type="checkbox" checked={draft.isActive}
            onChange={(e) => change('isActive', e.target.checked)} /> {t.publish}</label>
        </fieldset>
        <aside className="stack package-preview">
          <strong>{t.preview}</strong>
          <div className="package-preview-card">
            {preview && <img src={preview} alt="" width={640} height={360} />}
            <div>
              <strong>{draft.name || t.placeholder}</strong>
              {Number(draft.price) > 0 && <strong className="package-price">{price(Number(draft.price))}</strong>}
              <small>{draft.days ? t.days(number.format(Number(draft.days))) : t.forever}</small>
              <p>{lang === 'my' ? draft.descriptionMm : draft.descriptionEn}</p>
            </div>
          </div>
        </aside>
      </div>
      {error && <p role="alert" className="error">{localize(error)}</p>}
      <div className="actions">
        <Button type="submit" disabled={busy}>{busy ? t.saving : t.save}</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => {
          if (!dirty || window.confirm(t.discard)) close();
        }}>{t.cancel}</Button>
      </div>
    </form>}
  </section>;
}
