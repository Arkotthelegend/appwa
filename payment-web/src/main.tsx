import '@fontsource/noto-sans-myanmar/400.css';
import '@fontsource/noto-sans-myanmar/600.css';
import '@fontsource/noto-sans-myanmar/700.css';
import './styles.css';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from '@firebase/auth';
import { StrictMode, useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { api, auth, networkError, request } from './api';
import { Button } from './components/ui/button';
import { date, evidenceForm, money, statusText, type Product, type Submission } from './model';

const errorText = (error: unknown) => error instanceof Error ? error.message : networkError;
const warning = 'ဖန်သားပြင်ပုံ တင်ပေးရုံဖြင့် Premium အသုံးပြုခွင့် ချက်ချင်းမရပါ။ ငွေလွှဲမှတ်တမ်းကို စစ်ဆေးပြီးမှ အတည်ပြုပေးပါမည်။';
type Page = { items: Submission[]; next: number | null };

function Login() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try { await signInWithEmailAndPassword(auth, String(fields.get('email')).trim(), String(fields.get('password'))); }
    catch { setError('အကောင့်ဝင်၍ မရပါ။ အီးမေးလ်၊ စကားဝှက်နှင့် အင်တာနက်ချိတ်ဆက်မှုကို စစ်ဆေးပါ။'); }
    finally { setBusy(false); }
  }
  return <div className="signin">
    <div><h1>Premium အသုံးပြုခွင့်</h1><p>Reed အက်ပ်တွင် သုံးနေသည့် အကောင့်ဖြင့် ဝင်ပါ။</p></div>
    {auth ? <form onSubmit={login} className="paper stack">
      <label>အီးမေးလ်<input type="email" name="email" autoComplete="username" required /></label>
      <label>စကားဝှက်<input type="password" name="password" autoComplete="current-password" required /></label>
      <Button type="submit" disabled={busy}>{busy ? 'ဝင်နေသည်…' : 'အကောင့်ဝင်ရန်'}</Button>
      {error && <p role="alert" className="error">{error}</p>}
    </form> : <p role="status">အကောင့်ဝင်ရန် ဝန်ဆောင်မှု မသတ်မှတ်ရသေးပါ။</p>}
  </div>;
}

function Checkout({ payment, onChange, onClose }: { payment: Submission; onChange: (row: Submission) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');
  const [uploadId, setUploadId] = useState(() => crypto.randomUUID());
  const path = '/payments/submissions/' + payment.id;
  const amendment = payment.status === 'MORE_INFO_REQUIRED';
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function run(work: () => Promise<void>) {
    setBusy(true); setError('');
    try { await work(); }
    catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run(async () => onChange(await api<Submission>(path + '/evidence', evidenceForm(fields, uploadId, amendment))));
  }
  return <section className="paper stack" aria-labelledby="payment-title">
    <div className="spread"><h2 id="payment-title">{payment.productSnapshot.name}</h2>
      <Button variant="ghost" onClick={onClose} disabled={busy}>ပိတ်ရန်</Button></div>
    <span className="status" data-state={payment.status}>{statusText[payment.status]}</span>
    {payment.customerFeedback && <p className="notice">{payment.customerFeedback}</p>}
    {payment.status === 'DRAFT' && <>
      <dl className="transfer">
        <div><dt>လွှဲရမည့် ငွေပမာဏ</dt><dd className="figure">{money(payment.amountExpectedMmk)}</dd></div>
        <div><dt>KBZPay ငွေလက်ခံသူ</dt><dd>{payment.recipient.displayName} <bdi lang="en">{payment.recipient.transferIdentifier}</bdi></dd></div>
      </dl>
      <p>KBZPay တွင် လက်ခံသူအမည်နှင့် ဖုန်းနံပါတ်ကို တိုက်စစ်ပြီးမှ ငွေလွှဲပါ။ ငွေလွှဲပြီးလျှင် အောက်ပါ အချက်အလက်များကို ဖြည့်ပါ။</p>
    </>}
    {(payment.status === 'DRAFT' || amendment) && <form className="stack" onSubmit={submit}>
      <fieldset className="stack" disabled={busy}>
        {!amendment && <div className="fields">
          <label>လွှဲခဲ့သည့် ငွေပမာဏ (ကျပ်)<input name="amount" type="number" min="1" max="100000000" step="1" required defaultValue={payment.amountExpectedMmk} /></label>
          <label>ငွေလွှဲခဲ့သည့် အချိန် (မြန်မာစံတော်ချိန်)<input name="paidAt" type="datetime-local" required /></label>
          <label>ငွေလွှဲ အမှတ်စဉ် (ရှိလျှင်)<input name="reference" maxLength={80} /></label>
          <label>ငွေလွှဲသူ အမည် (လိုအပ်လျှင်)<input name="sender" maxLength={80} /></label>
          <label>ဖုန်းနံပါတ် နောက်ဆုံး ၄ လုံး (လိုအပ်လျှင်)<input name="phone" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} /></label>
        </div>}
        <label>ငွေလွှဲ ဖန်သားပြင်ပုံ<input type="file" name="screenshot" required accept="image/jpeg,image/png,image/webp"
          onChange={() => setUploadId(crypto.randomUUID())} /></label>
        <label>{amendment ? 'ဖြည့်စွက်အချက်အလက်' : 'မှတ်ချက် (ရှိလျှင်)'}<textarea name="notes" maxLength={1000} required={amendment} /></label>
        <p className="notice">{warning} PIN နှင့် OTP ကို မထည့်ပါနှင့်။</p>
        {!amendment && <label className="check"><input type="checkbox" name="confirmed" required /> ဖော်ပြထားသော အချက်အလက်များ မှန်ကန်ကြောင်း အတည်ပြုပါသည်။</label>}
        <Button type="submit">{busy ? 'တင်နေသည်…' : amendment ? 'ဖြည့်စွက်အချက်အလက် ပို့ရန်' : 'ငွေလွှဲမှတ်တမ်း တင်ရန်'}</Button>
      </fieldset>
    </form>}
    {payment.evidence.map((item) => <Button key={item.id} variant="outline" disabled={busy} onClick={() => void run(async () => {
      setPreview(URL.createObjectURL(await (await request(path + '/evidence/' + item.id)).blob()));
    })}>တင်ထားသော ပုံ ကြည့်ရန် · {date(item.createdAt)}</Button>)}
    {preview && <img className="evidence" src={preview} alt="တင်ထားသော ငွေလွှဲမှတ်တမ်း" />}
    {['DRAFT', 'SUBMITTED'].includes(payment.status) && <Button variant="ghost" disabled={busy} onClick={() => {
      if (window.confirm('ဤတောင်းဆိုမှုကို ပယ်ဖျက်မည်လား။')) {
        void run(async () => onChange(await api<Submission>(path + '/cancel', { requestId: crypto.randomUUID() })));
      }
    }}>တောင်းဆိုမှု ပယ်ဖျက်ရန်</Button>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

function Portal({ owner }: { owner: string }) {
  const [tab, setTab] = useState<'packages' | 'history'>('packages');
  const [products, setProducts] = useState<Product[]>([]);
  const [history, setHistory] = useState<Page>();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<Submission>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);

  async function openSubmission(row: Submission) {
    setBusy(true); setError('');
    try { setSelected(await api<Submission>('/payments/submissions/' + row.id)); }
    catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(75_000)]);
    setLoading(true); setError('');
    const load = tab === 'packages'
      ? api<Product[]>('/products', undefined, signal, true).then((rows) => { if (!signal.aborted) setProducts(rows); })
      : api<Page>('/payments/my-submissions?offset=' + offset, undefined, signal).then((rows) => { if (!signal.aborted) setHistory(rows); });
    void load.catch((error: unknown) => { if (!controller.signal.aborted) setError(errorText(error)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [tab, offset, reload]);

  async function start(product: Product) {
    const key = 'payment-draft:' + owner + ':' + product.id + ':' + product.version;
    setBusy(true); setError('');
    try {
      const requestId = sessionStorage.getItem(key) ?? crypto.randomUUID();
      sessionStorage.setItem(key, requestId);
      setSelected(await api<Submission>('/payments/submissions', { productId: product.id, version: product.version, requestId }));
      sessionStorage.removeItem(key);
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }

  return <>
    <h1>Premium အသုံးပြုခွင့်</h1>
    <nav aria-label="ငွေလွှဲဝန်ဆောင်မှု" className="nav">
      <Button variant={tab === 'packages' ? 'default' : 'outline'} aria-pressed={tab === 'packages'} disabled={busy}
        onClick={() => { setSelected(undefined); setTab('packages'); }}>အစီအစဉ်များ</Button>
      <Button variant={tab === 'history' ? 'default' : 'outline'} aria-pressed={tab === 'history'} disabled={busy}
        onClick={() => { setSelected(undefined); setTab('history'); setOffset(0); setReload(reload + 1); }}>ငွေလွှဲမှတ်တမ်း</Button>
    </nav>
    {error && <div className="spread notice"><p role="alert">{error}</p><Button variant="outline" onClick={() => setReload(reload + 1)}>စာရင်း ပြန်ဖွင့်ရန်</Button></div>}
    {selected ? <Checkout key={selected.id} payment={selected} onClose={() => {
      setSelected(undefined); setTab('history'); setOffset(0); setReload(reload + 1);
    }} onChange={(row) => { setSelected(row); setReload(reload + 1); }} /> : loading ? <p role="status">ဖွင့်နေသည်…</p> : tab === 'packages' ?
      <section className="catalog" aria-label="Premium အစီအစဉ်များ">
        {!products.length && !error && <p>လက်ရှိ ရွေးချယ်နိုင်သော အစီအစဉ် မရှိသေးပါ။</p>}
        {products.map((product) => <article className="package" key={product.id}>
          <div><h2>{product.name}</h2><p>{product.descriptionMm}</p></div>
          <p>{product.durationDays === null ? 'သက်တမ်းအကန့်အသတ်မရှိ' : Intl.NumberFormat('my-MM').format(product.durationDays) + ' ရက်'} · {
            ({ ALL: 'Premium မေးခွန်းအားလုံး', SUBJECT: 'သတ်မှတ် ဘာသာရပ်', PACK: 'သတ်မှတ် မေးခွန်းအစု' })[product.scope]}</p>
          <div className="package-action"><p className="figure">{money(product.priceMmk)}</p>
            <Button disabled={busy} onClick={() => void start(product)}>ရွေးချယ်ရန်</Button></div>
        </article>)}
      </section> : <section className="paper stack" aria-label="ငွေလွှဲမှတ်တမ်း">
        <Button variant="outline" onClick={() => setReload(reload + 1)}>အခြေအနေ ပြန်စစ်ရန်</Button>
        {!history?.items.length && !error && <p>ငွေလွှဲမှတ်တမ်း မရှိသေးပါ။</p>}
        {history?.items.map((row) => <button className="history-row" key={row.id} disabled={busy} onClick={() => void openSubmission(row)}>
          <span><strong>{row.productSnapshot.name}</strong><br />{date(row.createdAt)} · {money(row.amountExpectedMmk)}</span>
          <span className="status" data-state={row.status}>{statusText[row.status]}</span>
        </button>)}
        <div className="nav">{offset > 0 && <Button variant="outline" onClick={() => setOffset(Math.max(0, offset - 20))}>ရှေ့စာမျက်နှာ</Button>}
          {history?.next != null && <Button variant="outline" onClick={() => setOffset(history.next!)}>နောက်စာမျက်နှာ</Button>}</div>
      </section>}
  </>;
}

function App() {
  const [user, setUser] = useState<User | null | undefined>();
  const [error, setError] = useState('');
  useEffect(() => { if (auth) return onAuthStateChanged(auth, setUser); }, []);
  return <>
    <a className="skip" href="#content">အကြောင်းအရာသို့ သွားရန်</a>
    <header><div className="shell spread"><strong className="brand">
      <img src="/reed-logo.png" alt="" width="32" height="32" /> Reed
    </strong>
      {user && <div className="account"><bdi lang="en">{user.email}</bdi><Button variant="outline" onClick={() => {
        if (auth) void signOut(auth).catch(() => setError('အကောင့်မှ ထွက်၍ မရပါ။ ထပ်ကြိုးစားပါ။'));
      }}>ထွက်ရန်</Button></div>}</div></header>
    <main className="shell stack" id="content">
      {error && <p role="alert" className="error">{error}</p>}
      {auth && user === undefined ? <p role="status">ဖွင့်နေသည်…</p> : user ? <Portal key={user.uid} owner={user.uid} /> : <Login />}
    </main>
  </>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
