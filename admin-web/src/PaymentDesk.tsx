import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError, message, paymentEvidence, query, type Subject } from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';
import { displayDate } from './RevisionHistory';
import type { QueueLocation } from './adminLocation';

type Product = { id: string; sku: string; name: string; descriptionMm: string; descriptionEn: string;
  scope: string; scopeKey: string | null; priceMmk: number; durationDays: number | null; isActive: boolean; version: number };
type Grant = { id: string; userId: string; name: string; scope: string; scopeKey: string | null; expiresAt: string | null; status: string };
type Payment = { id: string; userId: string; productId: string; productSnapshot: Product; status: string; assignedReviewerId: string | null;
  source: 'SCREENSHOT' | 'ANDROID_REFERENCE'; amountExpectedMmk: number; amountClaimedMmk: number | null;
  claimedReference: string | null; verifiedReference: string | null;
  notes: string | null; customerFeedback: string | null; senderName: string | null; senderPhoneLast4: string | null;
  recipient: { displayName: string; maskedIdentifier: string }; evidence: { id: string; createdAt: string }[];
  submittedAt: string; paymentDate: string | null; verificationAt: string | null; activeEntitlements?: Grant[] };
type Event = { id: string; createdAt: string; actorId: string; decision: string; previousStatus: string; newStatus: string;
  notes: string | null; verifiedAmountMmk: number | null; verificationConfirmed: boolean; metadata?: Record<string, unknown> };
type Page<T> = { items: T[]; next: number | null };
type Audit = { id: string; actorId: string; entityId: string; action: string; createdAt: string; metadata: unknown };
type Queue = Page<Payment>;
const statuses = { SUBMITTED: 'တင်သွင်းထားသည်', UNDER_REVIEW: 'စစ်ဆေးနေသည်', MORE_INFO_REQUIRED: 'အချက်အလက် ထပ်ဖြည့်ရန်',
  ON_HOLD: 'ငွေမရရှိသေး၍ ဆိုင်းငံ့ထားသည်',
  APPROVED: 'အတည်ပြုပြီး', REJECTED: 'ပယ်ချပြီး', CANCELLED: 'ပယ်ဖျက်ပြီး' } as Record<string, string>;
const englishStatuses: Record<string, string> = {
  SUBMITTED: 'Submitted', UNDER_REVIEW: 'Under review', MORE_INFO_REQUIRED: 'More information needed',
  ON_HOLD: 'On hold · Payment not received', APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled',
};
const grantStatusLabels: Record<string, string> = {
  ACTIVE: 'အသုံးပြုနိုင်သည်', EXPIRED: 'သက်တမ်းကုန်ပြီး', REVOKED: 'အသုံးပြုခွင့် ရုပ်သိမ်းပြီး',
};
const grantScopeLabels: Record<string, string> = {
  ALL: 'Premium မေးခွန်းအားလုံး', SUBJECT: 'ဘာသာရပ်', PACK: 'မေးခွန်းအစု',
};
const mmk = (value: number) => new Intl.NumberFormat('my-MM').format(value) + ' ကျပ်';
const timestamp = (text: string, seconds = ':00') => new Date(text + (text.length === 16 ? seconds : '') + '+06:30').toISOString();
const value = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
const perm = (action: string) => ({ approve: 'payment.approve', reject: 'payment.reject', 'request-info': 'payment.review', hold: 'payment.review' })[action];
const checklist = {
  recipientHistory: 'လက်ခံသူ၏ တရားဝင် KBZPay မှတ်တမ်းတွင် ငွေဝင်ထားသည်။',
  amountMatches: 'လက်ခံရရှိသည့် ငွေပမာဏနှင့် သတ်မှတ်ငွေပမာဏ တူညီသည်။',
  submissionMatches: 'ငွေလွှဲချိန်နှင့် အချက်အလက်များသည် ဤတောင်းဆိုမှုနှင့် ကိုက်ညီသည်။',
  priorUseChecked: 'ဤငွေလွှဲကို ယခင်က အသုံးပြုထားခြင်း ရှိမရှိ စစ်ဆေးပြီးပါပြီ။',
  discrepanciesResolved: 'ကွဲလွဲချက်များကို ဖြေရှင်းပြီးပါပြီ။',
};

const paymentSourceCopy = {
  en: { queue: 'Payment queue', status: 'Status', anyStatus: 'All statuses', search: 'Search', searchHint: 'Package or reference',
    reset: 'Clear filters', filters: 'More filters', empty: 'No payments match these filters.', loading: 'Loading payments…',
    back: 'Back to payments', details: 'Submission details', history: 'Review history', expected: 'Expected amount',
    recipient: 'KPay recipient', transfer: 'Submitted reference', missingRef: 'Reference unavailable',
    claim: 'Take ownership', approveAction: 'Approve', reject: 'Reject', requestInfo: 'Request more information',
    own: 'This is your own submission. Ask another Payment Reviewer to claim and review it.',
    other: 'This payment is assigned to another reviewer.', noClaim: 'A Payment Reviewer can claim this submission.',
    staffing: 'Assign a reviewer', source: 'Submission method', all: 'All methods', reference: 'KPay reference from Android', screenshot: 'Portal screenshot',
    verify: 'Copy the reference, amount, and time from the receiving account’s official KPay history.',
    required: 'Enter the matching reference from the receiving account.', approve: 'Verify transfer and grant Premium',
    hold: 'Put payment on hold', holdFeedback: 'Optional instructions for the learner',
    holdNotice: 'The learner sees “Payment not received”. Verify the transfer to approve it later.' },
  my: { queue: 'ငွေလွှဲ မှတ်တမ်းများ', status: 'အခြေအနေ', anyStatus: 'အားလုံး', search: 'ရှာရန်', searchHint: 'အစီအစဉ် သို့မဟုတ် ငွေလွှဲအမှတ်',
    reset: 'စစ်ထုတ်မှု ရှင်းရန်', filters: 'အသေးစိတ် စစ်ထုတ်ရန်', empty: 'မှတ်တမ်း မတွေ့ပါ။', loading: 'ဖွင့်နေသည်…',
    back: 'ငွေလွှဲမှတ်တမ်းသို့ ပြန်သွားရန်', details: 'တင်သွင်းမှု အသေးစိတ်', history: 'စစ်ဆေးမှု မှတ်တမ်း', expected: 'သတ်မှတ်ငွေပမာဏ',
    recipient: 'ငွေလက်ခံသူ', transfer: 'ငွေလွှဲ အမှတ်စဉ်', missingRef: 'ငွေလွှဲအမှတ် မရှိပါ',
    claim: 'တာဝန်ယူရန်', approveAction: 'အတည်ပြုရန်', reject: 'ပယ်ချရန်', requestInfo: 'အချက်အလက် တောင်းရန်',
    own: 'ဤငွေပေးချေမှုကို သင်တင်သွင်းထားပါသည်။ အခြား ငွေပေးချေမှု စစ်ဆေးသူတစ်ဦးကို တာဝန်ယူ စစ်ဆေးခိုင်းပါ။',
    other: 'ဤငွေပေးချေမှုကို အခြားစစ်ဆေးသူတစ်ဦးအား တာဝန်ပေးထားပါသည်။', noClaim: 'ငွေပေးချေမှု စစ်ဆေးသူက ဤမှတ်တမ်းကို တာဝန်ယူနိုင်ပါသည်။',
    staffing: 'စစ်ဆေးသူ တာဝန်ပေးရန်', source: 'တင်သွင်းသည့်နည်းလမ်း', all: 'နည်းလမ်းအားလုံး', reference: 'Android မှ KPay ငွေလွှဲအမှတ်', screenshot: 'ဝက်ဘ်ဆိုက်မှ ဖန်သားပြင်ပုံ',
    verify: 'ငွေလက်ခံအကောင့်၏ တရားဝင် KPay မှတ်တမ်းမှ ငွေလွှဲအမှတ်၊ ပမာဏနှင့် အချိန်ကို ထည့်ပါ။',
    required: 'ငွေလက်ခံအကောင့်မှ ကိုက်ညီသည့် ငွေလွှဲအမှတ်ကို ထည့်ပါ။', approve: 'ငွေလွှဲမှု အတည်ပြုပြီး ပရီမီယံ အသုံးပြုခွင့်ပေးရန်',
    hold: 'ငွေပေးချေမှု ဆိုင်းငံ့ရန်', holdFeedback: 'အသုံးပြုသူအတွက် လမ်းညွှန်ချက် (ဖြည့်ရန် မလိုအပ်ပါ)',
    holdNotice: 'အသုံးပြုသူကို «ငွေပေးချေမှု မရရှိသေးပါ» ဟု ပြပါမည်။ ငွေလွှဲမှုကို စစ်ဆေးပြီးနောက် အတည်ပြုနိုင်ပါသည်။' },
};

function Paging({ offset, next, set }: { offset: number; next?: number | null; set: (offset: number) => void }) {
  return <div className="actions">
    {offset > 0 && <Button variant="outline" onClick={() => set(Math.max(0, offset - 20))}>ယခင်စာမျက်နှာ</Button>}
    {next != null && <Button variant="outline" onClick={() => set(next)}>နောက်စာမျက်နှာ</Button>}
  </div>;
}

function Review({ row, can, actor, changed, close }: { row: Payment; can: (code: string) => boolean; actor: string;
  changed: () => void; close: () => void }) {
  const { lang } = useI18n();
  const copy = paymentSourceCopy[lang];
  const isReference = row.source === 'ANDROID_REFERENCE';
  const [action, setAction] = useState('');
  const [offset, setOffset] = useState(0);
  const [history, setHistory] = useState<Page<Event>>();
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const keys = useRef(new Map<string, string>());
  const path = '/admin/payments/' + row.id;
  const labels = lang === 'en' ? englishStatuses : statuses;
  const heading = useRef<HTMLHeadingElement>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const onHold = row.status === 'ON_HOLD';
  const own = row.userId === actor;
  const open = ['SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'ON_HOLD'].includes(row.status);
  const canAssign = can('payment.assign');
  const canClaim = open && !own && !row.assignedReviewerId && canAssign && can('payment.review');
  const reviewing = row.assignedReviewerId === actor && row.userId !== actor && (row.status === 'UNDER_REVIEW' || onHold);
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    if (!historyOpen || !can('payment.audit.read')) return;
    const controller = new AbortController();
    void api<Page<Event>>(path + '/review-history?offset=' + offset, { signal: controller.signal }).then(setHistory)
      .catch((error: unknown) => { if (!controller.signal.aborted) setError(message(error)); });
    return () => controller.abort();
  }, [row, offset, historyOpen]); // Permissions are stable within the active workspace.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function act(suffix: string, fields: Record<string, unknown>, method = 'POST') {
    const key = suffix + JSON.stringify(fields);
    const requestId = keys.current.get(key) ?? crypto.randomUUID();
    keys.current.set(key, requestId);
    setBusy(true); setError('');
    try { await api(path + '/' + suffix, { method, body: { ...fields, requestId } }); setAction(''); changed(); }
    catch (failure) {
      setError(failure instanceof ApiError && failure.code === 'DUPLICATE_RECEIPT' ?
        'ဤငွေလွှဲကို အသုံးပြုထားပြီးဖြစ်သည်။ လက်ခံသူ၏ မူရင်းမှတ်တမ်းကို ပြန်စစ်ပါ။' : message(failure));
    } finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (action === 'approve') {
      const reference = value(fields, 'reference');
      if (!reference && (isReference || !fields.has('noReference'))) {
        setError(isReference ? copy.required : 'ငွေလွှဲအမှတ်စဉ် သို့မဟုတ် ထပ်တူငွေလွှဲ ရှိမရှိ စစ်ဆေးချက် လိုအပ်သည်။'); return;
      }
      if (!window.confirm('ငွေလက်ခံရရှိကြောင်း အတည်ပြုပြီး အသုံးပြုခွင့် ပေးမည်လား။')) return;
      void act(action, {
        verifiedAmountMmk: Number(fields.get('amount')), receivedAt: timestamp(value(fields, 'receivedAt')),
        verifiedReference: reference || undefined, referenceUnavailableReviewed: !reference ? true : undefined,
        notes: value(fields, 'notes'), checklist: Object.fromEntries(Object.keys(checklist).map((key) => [key, fields.has(key)])),
      });
    } else void act(action, { feedback: value(fields, 'feedback') || undefined, notes: value(fields, 'notes') || undefined });
  }

  return <section className="register stack payment-review">
    <div><Button variant="ghost" onClick={close}>{copy.back}</Button></div>
    <div className="payment-review-heading">
      <h3 ref={heading} tabIndex={-1}>{row.productSnapshot.name} · {labels[row.status]}</h3>
      <p className="muted">{isReference ? copy.reference : copy.screenshot}{row.submittedAt && <> · {displayDate(row.submittedAt)}</>}</p>
    </div>
    <dl className="payment-facts">
      <div><dt>{copy.expected}</dt><dd>{mmk(row.amountExpectedMmk)}</dd></div>
      <div><dt>{copy.transfer}</dt><dd>{row.claimedReference ? <code>{row.claimedReference}</code> : copy.missingRef}</dd></div>
      <div><dt>{copy.recipient}</dt><dd>{row.recipient.displayName} · {row.recipient.maskedIdentifier}</dd></div>
      {!isReference && row.amountClaimedMmk != null && <div><dt>{lang === 'en' ? 'Claimed amount' : 'တင်ပြထားသည့် ငွေလွှဲပမာဏ'}</dt><dd>{mmk(row.amountClaimedMmk)}</dd></div>}
      {!isReference && row.paymentDate && <div><dt>{lang === 'en' ? 'Reported transfer time' : 'ငွေလွှဲ အချိန်'}</dt><dd>{displayDate(row.paymentDate)}</dd></div>}
      {row.verifiedReference && <div><dt>{lang === 'en' ? 'Verified reference' : 'အတည်ပြုထားသည့် ငွေလွှဲအမှတ်စဉ်'}</dt><dd>{row.verifiedReference}</dd></div>}
      {Boolean(row.activeEntitlements?.length) && <div><dt>{lang === 'en' ? 'Active access' : 'လက်ရှိ အသုံးပြုခွင့်'}</dt><dd>{row.activeEntitlements?.map((item) => item.name + (item.expiresAt ? ' · ' + displayDate(item.expiresAt) : '')).join(', ')}</dd></div>}
    </dl>
    {open && own && <p className="notice">{copy.own}</p>}
    {open && !own && row.assignedReviewerId && row.assignedReviewerId !== actor && <p className="notice">{copy.other}</p>}
    {canClaim && <div><Button disabled={busy} onClick={() => void act('assign', {}, 'PATCH')}>{copy.claim}</Button></div>}
    {open && !own && !row.assignedReviewerId && !canClaim && <p className="notice">{copy.noClaim}</p>}
    {row.notes && <p>{row.notes}</p>}{row.customerFeedback && <p className="notice">{row.customerFeedback}</p>}
    {can('payment.review') && (row.assignedReviewerId === actor || can('admin.manage')) && <div className="actions">{row.evidence.map((item) =>
      <Button key={item.id} variant="outline" disabled={busy} onClick={async () => {
        setBusy(true); setError('');
        try { setPreview(URL.createObjectURL(await paymentEvidence(row.id, item.id))); }
        catch (error) { setError(message(error)); }
        finally { setBusy(false); }
      }}>ဖန်သားပြင်ပုံ · {displayDate(item.createdAt)}</Button>)}</div>}
    {preview && <div><img className="payment-preview" src={preview} alt="ငွေလွှဲ ဖန်သားပြင်ပုံ" /><Button variant="ghost" onClick={() => setPreview('')}>ပုံပိတ်ရန်</Button></div>}
    {reviewing && <div className="actions">{[['approve', copy.approveAction], ['request-info', copy.requestInfo], ['hold', copy.hold], ['reject', copy.reject]]
      .filter(([key]) => Boolean(key && perm(key) && can(perm(key)!) && !(isReference && key === 'request-info') &&
        (key !== 'hold' || (isReference && !onHold)))).map(([key, label]) =>
        <Button key={key} variant={(action || 'approve') === key ? 'default' : 'outline'} disabled={busy} onClick={() => setAction(key!)}>{label}</Button>)}</div>}
    {reviewing && action && <form className="inline-box stack" key={action} onSubmit={submit}>
      {action === 'approve' ? <>
        <p className="notice">{isReference ? copy.verify : 'တရားဝင် လက်ခံသူ အကောင့်၏ ငွေဝင်မှတ်တမ်းကို ဖွင့်ပြီး စစ်ဆေးပါ။ ဖန်သားပြင်ပုံ တစ်ခုတည်းဖြင့် အတည်မပြုပါနှင့်။'}</p>
        <label>အတည်ပြု ငွေပမာဏ<input type="number" name="amount" required min="1" max="100000000" /></label>
        <label>လက်ခံချိန် (မြန်မာစံတော်ချိန်)<input type="datetime-local" name="receivedAt" step="1" required /></label>
        <label>လက်ခံမှတ်တမ်း ငွေလွှဲအမှတ်စဉ်<input name="reference" maxLength={80} required={isReference} /></label>
        {!isReference && <label className="check"><input type="checkbox" name="noReference" /> အမှတ်စဉ် မရရှိပါ။ ပမာဏ၊ ရက်စွဲနှင့် အချိန်တူ အခြားမှတ်တမ်းများကို ထပ်မံတိုက်စစ်ပြီးပါပြီ။</label>}
        {Object.entries(checklist).map(([key, text]) => <label className="check" key={key}><input type="checkbox" name={key} required />{text}</label>)}
      </> : action === 'hold' ? <>
        <p className="notice">{copy.holdNotice}</p>
        <label>{copy.holdFeedback}<textarea name="feedback" maxLength={500} /></label>
      </> : <label>အသုံးပြုသူ မြင်ရမည့် အကြောင်းပြချက်<textarea name="feedback" maxLength={500} required /></label>}
      <label>စစ်ဆေးသူ မှတ်ချက်<textarea name="notes" maxLength={1500} required={action === 'approve'} /></label>
      <Button type="submit" disabled={busy}>{action === 'approve'
        ? (isReference ? copy.approve : 'ငွေလက်ခံမှု အတည်ပြုပြီး အသုံးပြုခွင့်ပေးရန်') : 'စစ်ဆေးမှုရလဒ် သိမ်းရန်'}</Button>
    </form>}
    {error && <p role="alert" className="error">{error}</p>}
    <details className="payment-disclosure">
      <summary>{copy.details}</summary>
      <dl className="payment-facts">
        <div><dt>{lang === 'en' ? 'Learner account' : 'အကောင့်'}</dt><dd><code>{row.userId}</code></dd></div>
        {row.assignedReviewerId && <div><dt>{lang === 'en' ? 'Assigned reviewer' : 'စစ်ဆေးသူ'}</dt><dd><code>{row.assignedReviewerId}</code></dd></div>}
        {!isReference && (row.senderName || row.senderPhoneLast4) && <div><dt>{lang === 'en' ? 'Sender' : 'ငွေလွှဲသူ'}</dt><dd>{row.senderName} {row.senderPhoneLast4 && '••••' + row.senderPhoneLast4}</dd></div>}
      </dl>
      {open && canAssign && can('admin.manage') && <form className="actions" onSubmit={(event) => {
        event.preventDefault();
        void act('assign', { reviewerId: value(new FormData(event.currentTarget), 'reviewer') }, 'PATCH');
      }}><label>{lang === 'en' ? 'Reviewer ID' : 'စစ်ဆေးသူ UUID'}<input required name="reviewer" /></label>
        <Button type="submit" variant="outline" disabled={busy}>{copy.staffing}</Button></form>}
    </details>
    {can('payment.audit.read') && <details className="payment-disclosure" onToggle={event => setHistoryOpen(event.currentTarget.open)}>
      <summary>{copy.history}</summary>
      {history && <div className="stack">
        {history.items.length === 0 && <p className="muted">{lang === 'en' ? 'No review activity yet.' : 'စစ်ဆေးမှု မရှိသေးပါ။'}</p>}
      {history.items.map((item) => <article key={item.id} className="inline-box">
        <p>{item.decision} · {labels[item.newStatus] ?? item.newStatus} · {displayDate(item.createdAt)}</p><p>{item.actorId}</p>
        {item.verifiedAmountMmk && <p>{mmk(item.verifiedAmountMmk)} · {String(item.metadata?.receivedAt ?? '')}</p>}
        {item.notes && <p>{item.notes}</p>}
        {typeof item.metadata?.customerNote === 'string' && <p>{item.metadata.customerNote}</p>}
      </article>)}
      <Paging offset={offset} next={history.next} set={setOffset} /></div>}
    </details>}
  </section>;
}

function PaymentQueue({ can, actor, search, updateSearch }: QueueLocation & { can: (code: string) => boolean; actor: string }) {
  const { lang } = useI18n();
  const copy = paymentSourceCopy[lang];
  const labels = lang === 'en' ? englishStatuses : statuses;
  const [filters, setFilters] = useState<Record<string, string>>({});
  const offset = Math.max(0, Math.min(10_000, Number.parseInt(search.get('offset') ?? '0', 10) || 0));
  const [data, setData] = useState<Queue>();
  const picked = search.get('record');
  const status = search.get('status') ?? '';
  const productId = search.get('productId') ?? '';
  const [draftStatus, setDraftStatus] = useState(status);
  const [draftProduct, setDraftProduct] = useState(productId);
  useEffect(() => { setDraftStatus(status); setDraftProduct(productId); }, [status, productId]);
  const [payment, setPayment] = useState<Payment>();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setData(undefined);
    void api<Queue>(query('/admin/payments', { ...filters, status, productId, offset: String(offset) }), { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setData(value); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setError(message(error)); });
    return () => controller.abort();
  }, [filters, status, productId, offset, revision]);
  useEffect(() => {
    const controller = new AbortController();
    if (picked) void api<Payment>('/admin/payments/' + encodeURIComponent(picked), { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setPayment(value); })
      .catch((error: unknown) => { if (!controller.signal.aborted) { setError(message(error)); setPayment(undefined); } });
    return () => controller.abort();
  }, [picked, revision]);

  return <div className="stack">
    <div hidden={Boolean(picked)}>
    <form className="register stack payment-filter" onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const values: Record<string, string> = {};
      for (const [key, raw] of fields.entries()) {
        const text = String(raw).trim();
        if (text && key !== 'status' && key !== 'productId') values[key] = (key.endsWith('From') || key.endsWith('To')) ?
          timestamp(text, key.endsWith('To') ? ':59' : ':00') : text;
      }
      setPayment(undefined); setFilters(values);
      updateSearch({ record: undefined, offset: undefined, status: draftStatus, productId: draftProduct.trim() });
    }}>
      <div className="payment-filter-fields">
        <label>{copy.status}<select name="status" value={draftStatus} onChange={event => setDraftStatus(event.target.value)}><option value="">{copy.anyStatus}</option>
          {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>{copy.search}<input name="q" placeholder={copy.searchHint} /></label>
        <label>{copy.source}<select name="source"><option value="">{copy.all}</option>
          <option value="ANDROID_REFERENCE">{copy.reference}</option><option value="SCREENSHOT">{copy.screenshot}</option>
        </select></label>
      </div>
      <details className="question-more-filters">
        <summary>{copy.filters}</summary>
        <div className="payment-detail">
        <label>အစီအစဉ် UUID<input name="productId" value={draftProduct} onChange={event => setDraftProduct(event.target.value)} /></label><label>အသုံးပြုသူ UUID<input name="userId" /></label>
        <label>စစ်ဆေးသူ UUID<input name="reviewerId" /></label><label>ငွေလွှဲ အမှတ်စဉ်<input name="reference" /></label>
        <label>လွှဲထားသည့် ငွေပမာဏ<input type="number" min={1} name="amount" /></label>
        {[['paymentFrom', 'လွှဲသည့် အစချိန်'], ['paymentTo', 'လွှဲသည့် အဆုံးချိန်'],
          ['submittedFrom', 'တင်သည့် အစချိန်'], ['submittedTo', 'တင်သည့် အဆုံးချိန်']].map(([key, label]) =>
          <label key={key}>{label} (မြန်မာစံတော်ချိန်)<input type="datetime-local" name={key} /></label>)}
              </div>
      </details>
      <div className="actions"><Button type="submit">{copy.search}</Button>
        <Button type="reset" variant="ghost" onClick={() => {
          setPayment(undefined); setFilters({}); setDraftStatus(''); setDraftProduct('');
          updateSearch({ record: undefined, offset: undefined, status: undefined, productId: undefined });
        }}>{copy.reset}</Button></div>
    </form>
    <section className="register stack payment-queue"><h3>{copy.queue}</h3>
      {!data && !error && <p role="status">{copy.loading}</p>}
      {data?.items.length === 0 && <p>{copy.empty}</p>}
      {data?.items.map((row) => <button key={row.id} className="question-row payment-queue-row" onClick={() => updateSearch({ record: row.id })}>
        <span><strong>{row.productSnapshot.name}</strong>
          <span className="muted">{row.source === 'ANDROID_REFERENCE' ? copy.reference : copy.screenshot}{row.claimedReference && <> · <code>{row.claimedReference}</code></>}</span></span>
        <span><strong>{mmk(row.amountClaimedMmk ?? row.amountExpectedMmk)}</strong>
          <span className="muted">{row.submittedAt && displayDate(row.submittedAt)}</span></span>
        <span className="payment-queue-status">{labels[row.status]}</span>
      </button>)}
      <Paging offset={offset} next={data?.next} set={value => updateSearch({ offset: String(value), record: undefined })} />
    </section>
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    {picked && payment?.id === picked && <Review key={picked} row={payment} can={can} actor={actor}
      close={() => { updateSearch({ record: undefined }); setPayment(undefined); }} changed={() => setRevision((key) => key + 1)} />}
    {picked && payment?.id !== picked && <section className="register stack">
      <div><Button variant="ghost" onClick={() => updateSearch({ record: undefined })}>{copy.back}</Button></div>
      {!error && <p role="status">{copy.loading}</p>}
    </section>}
  </div>;
}

type Recipient = { id: string; displayName: string; maskedIdentifier: string; isActive: boolean };
function Products({ subjects }: { subjects: Subject[] }) {
  const [rows, setRows] = useState<Product[]>([]);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [selected, setSelected] = useState<Product>();
  const [scope, setScope] = useState('ALL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const recipientRequest = useRef(crypto.randomUUID());
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([api<Product[]>('/admin/products', { signal: controller.signal }),
      api<Recipient[]>('/admin/payment-recipients', { signal: controller.signal })]).then(([rows, recipients]) => {
      setRows(rows); setRecipients(recipients);
    }).catch((failure: unknown) => { if (!controller.signal.aborted) setError(message(failure)); });
    return () => controller.abort();
  }, [revision]);
  async function save(event: FormEvent<HTMLFormElement>, recipient = false) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError(''); setNotice('');
    try {
      if (recipient) {
        await api('/admin/payment-recipients', { method: 'POST', body: {
          displayName: value(form, 'name'), transferIdentifier: value(form, 'identifier'), isActive: form.has('active'),
          requestId: recipientRequest.current,
        } });
        recipientRequest.current = crypto.randomUUID();
      } else {
        const path = '/admin/products' + (selected ? '/' + selected.id : '');
        await api(path, { method: selected ? 'PATCH' : 'POST', body: {
          sku: value(form, 'sku'), name: value(form, 'name'), descriptionMm: value(form, 'mm'), descriptionEn: value(form, 'en'),
          priceMmk: Number(value(form, 'price')), durationDays: Number(value(form, 'days')) || null,
          scope, scopeKey: scope === 'ALL' ? null : value(form, 'scopeKey'), isActive: form.has('active'),
          ...(selected && { version: selected.version }),
        } });
        setSelected(undefined); setScope('ALL');
      }
      setNotice('သိမ်းပြီးပါပြီ။'); setRevision((key) => key + 1);
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  return <div className="stack">
    {notice && <p role="status" className="notice">{notice}</p>}{error && <p role="alert" className="error">{error}</p>}
    <section className="register stack"><h3>Premium အစီအစဉ်များ</h3>
      <div className="actions"><Button variant="outline" onClick={() => { setSelected(undefined); setScope('ALL'); }}>အစီအစဉ်အသစ်</Button>
        {rows.map((row) => <Button variant="outline" key={row.id} onClick={() => { setSelected(row); setScope(row.scope); }}>
          {row.name} · {mmk(row.priceMmk)}{row.isActive ? '' : ' · ပိတ်ထားသည်'}</Button>)}</div>
      <form key={selected?.id ?? 'new'} className="stack" onSubmit={(event) => void save(event)}>
        <div className="payment-detail">
          <label>အစီအစဉ်ကုဒ်<input name="sku" defaultValue={selected?.sku} pattern="[A-Z0-9_]{2,48}" required /></label>
          <label>အမည်<input name="name" defaultValue={selected?.name} maxLength={120} required /></label>
          <label>ဈေးနှုန်း (ကျပ်)<input name="price" type="number" defaultValue={selected?.priceMmk} min="1" max="100000000" required /></label>
          <label>အသုံးပြုနိုင်သည့် ရက် (အကန့်အသတ်မရှိလျှင် ချန်ထားပါ)<input name="days" type="number" min="1" max="3650" defaultValue={selected?.durationDays ?? ''} /></label>
          <label>အသုံးပြုခွင့်<select value={scope} onChange={(event) => setScope(event.target.value)}>
            <option value="ALL">Premium အားလုံး</option><option value="SUBJECT">ဘာသာရပ်</option><option value="PACK">မေးခွန်းအစု</option></select></label>
          {scope === 'SUBJECT' && <label>ဘာသာရပ်<select name="scopeKey" defaultValue={selected?.scopeKey ?? ''} required>
            <option value="">ဘာသာရပ် ရွေးပါ</option>{subjects.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>}
          {scope === 'PACK' && <label>မေးခွန်းအစု ကုဒ်<input name="scopeKey" pattern="[A-Z0-9_]{2,48}" required defaultValue={selected?.scope === 'PACK' ? selected.scopeKey ?? '' : ''} /></label>}
        </div>
        <label>ဖော်ပြချက် (မြန်မာ)<textarea name="mm" required maxLength={1000} defaultValue={selected?.descriptionMm} /></label>
        <label>ဖော်ပြချက် (အင်္ဂလိပ်)<textarea name="en" required maxLength={1000} defaultValue={selected?.descriptionEn} /></label>
        <label className="check"><input name="active" type="checkbox" defaultChecked={selected?.isActive} /> ဝက်ဘ်ဆိုက်တွင် ပြရန်</label>
        <Button type="submit" disabled={busy}>အစီအစဉ် သိမ်းရန်</Button>
      </form>
    </section>
    <section className="register stack"><h3>KBZPay ငွေလက်ခံသူ</h3>
      {recipients.map((row) => <p key={row.id}>{row.displayName} · {row.maskedIdentifier} · {row.isActive ? 'ဖွင့်ထားသည်' : 'ပိတ်ထားသည်'}</p>)}
      <form onChange={() => { recipientRequest.current = crypto.randomUUID(); }} className="stack" onSubmit={(event) => void save(event, true)}>
        <label>လက်ခံသူအမည်<input name="name" required maxLength={120} /></label>
        <label>လက်ခံသူ KBZPay ဖုန်းနံပါတ်<input name="identifier" required pattern="09[0-9]{7,9}" /></label>
        <label className="check"><input name="active" type="checkbox" defaultChecked /> ငွေလက်ခံရန် ဖွင့်ထားမည်</label>
        <Button type="submit" disabled={busy}>လက်ခံသူ သိမ်းရန်</Button>
      </form>
    </section>
  </div>;
}

function AccessDesk({ can }: { can: (code: string) => boolean }) {
  const { lang } = useI18n();
  const statusLabels = lang === 'my' ? grantStatusLabels : undefined;
  const scopeLabels = lang === 'my' ? grantScopeLabels : undefined;
  const [data, setData] = useState<Page<Grant>>();
  const [offset, setOffset] = useState(0);
  const [user, setUser] = useState('');
  const [revision, setRevision] = useState(0);
  const [action, setAction] = useState<{ id: string; type: 'revoke' | 'extend'; requestId: string }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void api<Page<Grant>>(query('/admin/entitlements', { offset: String(offset), userId: user }), { signal: controller.signal })
      .then(setData).catch((failure: unknown) => { if (!controller.signal.aborted) setError(message(failure)); });
    return () => controller.abort();
  }, [user, offset, revision]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try { await api('/admin/entitlements/' + action.id + '/' + action.type, { method: 'POST', body: {
      requestId: action.requestId, reason: value(fields, 'reason'), confirmed: fields.has('confirmed'),
      ...(action.type === 'extend' && { days: Number(value(fields, 'days')) }),
    } }); setAction(undefined); setRevision((key) => key + 1); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  return <section className="register stack"><h3>Premium အသုံးပြုခွင့်များ</h3>
    <form className="actions" onSubmit={(event) => {
      event.preventDefault(); setOffset(0); setUser(value(new FormData(event.currentTarget), 'user')); setRevision((key) => key + 1);
    }}><label>အသုံးပြုသူ UUID<input name="user" /></label><Button type="submit">ရှာရန်</Button></form>
    {error && <p role="alert" className="error">{error}</p>}
    {data?.items.map((row) => <article className="inline-box stack" key={row.id}>
      <strong>{row.name} · {statusLabels?.[row.status] ?? row.status}</strong>
      <p>{scopeLabels?.[row.scope] ?? row.scope} {row.scopeKey} · {row.expiresAt ? displayDate(row.expiresAt) : 'သက်တမ်းအကန့်အသတ်မရှိ'}</p>
      <p>{row.userId}</p>
      {row.status !== 'REVOKED' && <div className="actions">
        {row.expiresAt && can('entitlement.extend') && <Button variant="outline" onClick={() => setAction({ id: row.id, type: 'extend', requestId: crypto.randomUUID() })}>သက်တမ်းတိုးရန်</Button>}
        {can('entitlement.revoke') && <Button variant="outline" onClick={() => setAction({ id: row.id, type: 'revoke', requestId: crypto.randomUUID() })}>အသုံးပြုခွင့် ရုပ်သိမ်းရန်</Button>}
      </div>}
      {action?.id === row.id && <form className="stack" onSubmit={(event) => void save(event)}>
        <label>အကြောင်းပြချက်<textarea name="reason" required maxLength={500} /></label>
        {action.type === 'extend' && <label>တိုးမည့် ရက်<input type="number" name="days" required min="1" max="3650" /></label>}
        <label className="check"><input type="checkbox" required name="confirmed" /> ပြောင်းလဲမှုကို အတည်ပြုသည်။</label>
        <div className="actions"><Button type="submit" disabled={busy}>အတည်ပြုရန်</Button><Button variant="ghost" onClick={() => setAction(undefined)}>မလုပ်တော့ပါ</Button></div>
      </form>}
    </article>)}
    <Paging offset={offset} next={data?.next} set={setOffset} />
  </section>;
}

function PaymentAuditDesk() {
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<Page<Audit>>();
  const [error, setError] = useState('');
  const [evidence, setEvidence] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void api<Page<Audit>>('/admin/payment-audit?offset=' + offset, { signal: controller.signal }).then(setPage)
      .catch((failure: unknown) => { if (!controller.signal.aborted) setError(message(failure)); });
    return () => controller.abort();
  }, [offset, revision]);
  async function purge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm(evidence ? 'ရွေးထားသော ဖန်သားပြင်ပုံကို ဖျက်မည်လား။' : 'သိမ်းဆည်းကာလ ကုန်သော ပုံများကို ရှင်းမည်လား။')) return;
    setBusy(true); setError('');
    try {
      await api('/admin/payment-evidence/purge', { method: 'POST', body: { evidenceId: evidence.trim() || undefined, confirmed: true } });
      setEvidence('');
      setOffset(0);
      setRevision((key) => key + 1);
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  return <section className="register stack">
    <h3>ငွေပေးချေမှု စီမံမှု မှတ်တမ်း</h3>
    <details className="detail-disclosure"><summary>ဖန်သားပြင်ပုံ ရှင်းရန်</summary>
    <form className="stack" onSubmit={(event) => void purge(event)}>
      <label>သီးသန့် ဖျက်ရန် ဖန်သားပြင်ပုံ UUID (သိမ်းဆည်းကာလကုန်သော ပုံများအတွက် ချန်ထားပါ)
        <input value={evidence} onChange={(event) => setEvidence(event.target.value)} />
      </label>
      <Button variant="outline" type="submit" disabled={busy}>ဖန်သားပြင်ပုံ ရှင်းရန်</Button>
    </form>
    </details>
    {error && <p className="error" role="alert">{error}</p>}
    {page?.items.map((row) => <article className="inline-box" key={row.id}>
      <p><strong>{row.action}</strong> · {displayDate(row.createdAt)}</p>
      <p>{row.entityId} · {row.actorId}</p>
      {row.metadata != null && <details><summary>မှတ်တမ်းအသေးစိတ်</summary><pre className="payment-audit-meta">{JSON.stringify(row.metadata, null, 2)}</pre></details>}
    </article>)}
    <Paging offset={offset} next={page?.next} set={setOffset} />
  </section>;
}

export function PaymentDesk({ can, actor, subjects, search, updateSearch }: QueueLocation & { can: (code: string) => boolean; actor: string; subjects: Subject[] }) {
  const { lang } = useI18n();
  const english = lang === 'en';
  const tabs = [
    { key: 'queue', label: english ? 'Reviews' : 'စစ်ဆေးမှုများ', allowed: can('payment.read') },
    { key: 'products', label: english ? 'Packages and recipients' : 'အစီအစဉ်နှင့် လက်ခံသူ', allowed: can('product.manage') },
    { key: 'entitlements', label: english ? 'Access grants' : 'အသုံးပြုခွင့်', allowed: can('entitlement.read') && can('admin.manage') },
    { key: 'audit', label: english ? 'Audit log' : 'စီမံမှု မှတ်တမ်း', allowed: can('payment.audit.read') && can('admin.manage') },
  ].filter((item) => item.allowed);
  const tab = tabs.find(({ key }) => key === search.get('view'))?.key ?? tabs[0]?.key;
  return <section className="stack">
    {tabs.length > 1 && <div className="desk-tabs" role="group" aria-label={english ? 'Payment sections' : 'ငွေပေးချေမှု'}>
      {tabs.map(({ key, label }) =>
        <button type="button" key={key} aria-current={tab === key ? 'page' : undefined}
          onClick={() => updateSearch({ view: key, record: undefined })}>{label}</button>)}
    </div>}
    {tab === 'queue' && can('payment.read') && <PaymentQueue can={can} actor={actor} search={search} updateSearch={updateSearch} />}
    {tab === 'products' && can('product.manage') && <Products subjects={subjects} />}
    {tab === 'entitlements' && can('entitlement.read') && can('admin.manage') && <AccessDesk can={can} />}
    {tab === 'audit' && can('payment.audit.read') && can('admin.manage') && <PaymentAuditDesk />}
  </section>;
}
