import { useI18n } from './i18n';
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { api, imageBlob, message, type ImageAsset } from './api';
import { Button } from './components/ui/button';

const MarkdownBody = lazy(() => import('./MarkdownBody'));

export function RichText({ text }: { text: string }) {
  return <Suspense fallback={<p className="whitespace-pre-wrap">{text}</p>}><MarkdownBody text={text} /></Suspense>;
}

export function AssetPreview({ image }: { image: ImageAsset | null | undefined }) {
  const { localize } = useI18n();
  const [state, setState] = useState<{ id: string; url?: string }>();
  useEffect(() => {
    if (!image) return;
    const request = new AbortController();
    let url: string | undefined;
    imageBlob(image.id, request.signal).then((blob) => {
      if (request.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setState({ id: image.id, url });
    }).catch(() => { if (!request.signal.aborted) setState({ id: image.id }); });
    return () => { request.abort(); if (url) URL.revokeObjectURL(url); };
  }, [image]);
  if (!image) return null;
  if (state?.id !== image.id) return <p className="muted" role="status">{localize("ပုံကို ရယူနေပါသည်…")}</p>;
  return state.url ? <img className="diagram" src={state.url} alt={image.alt} /> : <p role="status">{localize("ပုံကို ဖွင့်၍ မရပါ။")}</p>;
}

export function UploadField({ label, image, change }: {
  label: string; image: ImageAsset | null; change: (image: ImageAsset | null) => void;
}) {
  const { localize } = useI18n();
  const [file, setFile] = useState<File>();
  const [alt, setAlt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file || !alt.trim() || busy) return;
    if (file.size > 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('1 MiB ထက်မကြီးသည့် PNG၊ JPEG သို့မဟုတ် WebP ပုံကို ရွေးပါ။');
      return;
    }
    const body = new FormData();
    body.set('image', file);
    body.set('alt', alt.trim());
    setBusy(true);
    setError('');
    try { change(await api<ImageAsset>('/admin/assets', { method: 'POST', body })); setFile(undefined); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  return <details className="inline-box">
    <summary>{label}{image ? ' ✓' : ''}</summary>
    <div className="stack">
      <AssetPreview image={image} />
      <label>{localize("ပုံရွေးရန်")}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
        onChange={(event) => setFile(event.target.files?.[0])} /></label>
      <label>{localize("ပုံအကြောင်း ဖော်ပြချက်")}<input maxLength={160} value={alt} onChange={(event) => setAlt(event.target.value)} /></label>
      <div className="actions">
        <Button variant="outline" disabled={busy || !file || !alt.trim()} onClick={(event) => void upload(event)}>{localize("ပုံ တင်ရန်")}</Button>
        {image && <Button variant="ghost" disabled={busy} onClick={() => change(null)}>{localize("ပုံ ဖယ်ရန်")}</Button>}
      </div>
      {error && <p role="alert" className="error">{localize(error)}</p>}
    </div>
  </details>;
}
