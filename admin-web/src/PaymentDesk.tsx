import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AdminDialog, type AdminDialogState } from './AdminDialog';
import { api, ApiError, message, paymentEvidence, personLabel, query, type PersonSummary, type Subject } from './api';
import { PaymentSales, salesCopy } from './PaymentSales';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';
import type { QueueLocation } from './adminLocation';

import { PremiumPackages, type Product } from './PremiumPackages';

type Grant = { id: string; userId: string; user?: PersonSummary | null; name: string; scope: string; scopeKey: string | null; expiresAt: string | null; status: string };
type Payment = { id: string; userId: string; user?: PersonSummary | null; productId: string; productSnapshot: Product; status: string; assignedReviewerId: string | null;
  reviewer?: PersonSummary | null;
  source: 'SCREENSHOT' | 'ANDROID_REFERENCE'; amountExpectedMmk: number; amountClaimedMmk: number | null;
  claimedReference: string | null; verifiedReference: string | null;
  notes: string | null; customerFeedback: string | null; senderName: string | null; senderPhoneLast4: string | null;
  paymentMethod: string; recipient: { displayName: string; maskedIdentifier: string }; evidence: { id: string; createdAt: string }[];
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
const mmk = (value: number, lang: 'my' | 'en') =>
  new Intl.NumberFormat(lang === 'my' ? 'my-MM' : 'en-US').format(value) + (lang === 'my' ? ' ကျပ်' : ' MMK');
const timestamp = (text: string, seconds = ':00') => new Date(text + (text.length === 16 ? seconds : '') + '+06:30').toISOString();
const yangonInputValue = (iso?: string | null) => {
  const parsed = iso ? Date.parse(iso) : Number.NaN;
  const ms = Number.isFinite(parsed) ? parsed : Date.now();
  return new Date(ms + 390 * 60_000).toISOString().slice(0, 19);
};
const value = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
const perm = (action: string) => ({ approve: 'payment.approve', reject: 'payment.reject', 'request-info': 'payment.review', hold: 'payment.review' })[action];
const checklistKeys = ['recipientHistory', 'amountMatches', 'submissionMatches', 'priorUseChecked', 'discrepanciesResolved'] as const;

const paymentSourceCopy = {
  en: { queue: 'Payment queue', status: 'Status', anyStatus: 'All statuses', search: 'Search', searchHint: 'Package or reference',
    reset: 'Clear filters', filters: 'More filters', empty: 'No payments match these filters.', loading: 'Loading payments…',
    back: 'Back to payments', details: 'Submission details', history: 'Review history', expected: 'Expected amount',
    recipient: 'Recipient', transfer: 'Submitted reference', missingRef: 'Reference unavailable',
    claim: 'Take ownership', approveAction: 'Approve', reject: 'Reject', requestInfo: 'Request more information',
    own: 'This is your own submission. Ask another Superadmin to claim and review it.',
    other: 'This payment is assigned to another reviewer.', noClaim: 'A Superadmin can claim this submission.',
    staffing: 'Assign a reviewer', source: 'Submission method', all: 'All methods', reference: 'Reference from Android', screenshot: 'Portal screenshot',
    verify: 'Copy the reference, amount, and time from the receiving account’s official history.',
    required: 'Enter the matching reference from the receiving account.', approve: 'Verify transfer and grant Premium',
    hold: 'Put payment on hold', holdFeedback: 'Optional instructions for the learner',
    holdNotice: 'The learner sees “Payment not received”. Verify the transfer to approve it later.' },
  my: { queue: 'ငွေလွှဲ မှတ်တမ်းများ', status: 'အခြေအနေ', anyStatus: 'အားလုံး', search: 'ရှာရန်', searchHint: 'အစီအစဉ် သို့မဟုတ် ငွေလွှဲအမှတ်',
    reset: 'စစ်ထုတ်မှု ရှင်းရန်', filters: 'အသေးစိတ် စစ်ထုတ်ရန်', empty: 'မှတ်တမ်း မတွေ့ပါ။', loading: 'ဖွင့်နေသည်…',
    back: 'ငွေလွှဲမှတ်တမ်းသို့ ပြန်သွားရန်', details: 'တင်သွင်းမှု အသေးစိတ်', history: 'စစ်ဆေးမှု မှတ်တမ်း', expected: 'သတ်မှတ်ငွေပမာဏ',
    recipient: 'ငွေလက်ခံသူ', transfer: 'ငွေလွှဲ အမှတ်စဉ်', missingRef: 'ငွေလွှဲအမှတ် မရှိပါ',
    claim: 'တာဝန်ယူရန်', approveAction: 'အတည်ပြုရန်', reject: 'ပယ်ချရန်', requestInfo: 'အချက်အလက် တောင်းရန်',
    own: 'ဤငွေပေးချေမှုကို သင်တင်သွင်းထားပါသည်။ အခြား အထက်အဆင့် စီမံသူတစ်ဦးကို တာဝန်ယူ စစ်ဆေးခိုင်းပါ။',
    other: 'ဤငွေပေးချေမှုကို အခြားစစ်ဆေးသူတစ်ဦးအား တာဝန်ပေးထားပါသည်။', noClaim: 'အထက်အဆင့် စီမံသူက ဤမှတ်တမ်းကို တာဝန်ယူနိုင်ပါသည်။',
    staffing: 'စစ်ဆေးသူ တာဝန်ပေးရန်', source: 'တင်သွင်းသည့်နည်းလမ်း', all: 'နည်းလမ်းအားလုံး', reference: 'Android မှ ငွေလွှဲအမှတ်', screenshot: 'ဝက်ဘ်ဆိုက်မှ ဖန်သားပြင်ပုံ',
    verify: 'ငွေလက်ခံအကောင့်၏ တရားဝင် မှတ်တမ်းမှ ငွေလွှဲအမှတ်၊ ပမာဏနှင့် အချိန်ကို ထည့်ပါ။',
    required: 'ငွေလက်ခံအကောင့်မှ ကိုက်ညီသည့် ငွေလွှဲအမှတ်ကို ထည့်ပါ။', approve: 'ငွေလွှဲမှု အတည်ပြုပြီး ပရီမီယံ အသုံးပြုခွင့်ပေးရန်',
    hold: 'ငွေပေးချေမှု ဆိုင်းငံ့ရန်', holdFeedback: 'အသုံးပြုသူအတွက် လမ်းညွှန်ချက် (ဖြည့်ရန် မလိုအပ်ပါ)',
    holdNotice: 'အသုံးပြုသူကို «ငွေပေးချေမှု မရရှိသေးပါ» ဟု ပြပါမည်။ ငွေလွှဲမှုကို စစ်ဆေးပြီးနောက် အတည်ပြုနိုင်ပါသည်။' },
};

function Paging({ offset, next, set }: { offset: number; next?: number | null; set: (offset: number) => void }) {
  const { localize } = useI18n();
  return <div className="actions">
    {offset > 0 && <Button variant="outline" onClick={() => set(Math.max(0, offset - 20))}>{localize("ယခင်စာမျက်နှာ")}</Button>}
    {next != null && <Button variant="outline" onClick={() => set(next)}>{localize("နောက်စာမျက်နှာ")}</Button>}
  </div>;
}

function Review({ row, can, actor, changed, close }: { row: Payment; can: (code: string) => boolean; actor: string;
  changed: () => void; close: () => void }) {
  const { lang, localize, formatDate: displayDate } = useI18n();
  const copy = paymentSourceCopy[lang];
  const isReference = row.source === 'ANDROID_REFERENCE';
  const [action, setAction] = useState('');
  const [offset, setOffset] = useState(0);
  const [history, setHistory] = useState<Page<Event>>();
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);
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
  const canAct = reviewing || canClaim;
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    if (!historyOpen || !can('payment.audit.read')) return;
    const controller = new AbortController();
    void api<Page<Event>>(path + '/review-history?offset=' + offset, { signal: controller.signal }).then(setHistory)
      .catch((error: unknown) => { if (!controller.signal.aborted) setError(message(error)); });
    return () => controller.abort();
  }, [row, offset, historyOpen]); // Permissions are stable within the active workspace.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function act(suffix: string, fields: Record<string, unknown>, method = 'POST', autoClaim = false) {
    setBusy(true); setError('');
    try {
      if (autoClaim) {
        const claimKey = 'assign:auto';
        const claimRequestId = keys.current.get(claimKey) ?? crypto.randomUUID();
        keys.current.set(claimKey, claimRequestId);
        await api(path + '/assign', { method: 'PATCH', body: { requestId: claimRequestId } });
      }
      const key = suffix + JSON.stringify(fields);
      const requestId = keys.current.get(key) ?? crypto.randomUUID();
      keys.current.set(key, requestId);
      await api(path + '/' + suffix, { method, body: { ...fields, requestId } });
      setAction(''); changed();
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.code === 'DUPLICATE_RECEIPT'
          ? (lang === 'en'
              ? 'This transfer reference has already been used. Recheck the official receiving history.'
              : 'ဤငွေလွှဲကို အသုံးပြုထားပြီးဖြစ်သည်။ လက်ခံသူ၏ မူရင်းမှတ်တမ်းကို ပြန်စစ်ပါ။')
          : message(failure),
      );
    } finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const shouldClaim = !reviewing && canClaim;
    if (action === 'approve') {
      const reference = value(fields, 'reference');
      if (!reference && (isReference || !fields.has('noReference'))) {
        setError(
          isReference
            ? copy.required
            : (lang === 'en'
                ? 'Enter a transaction reference or confirm the duplicate-transfer check.'
                : 'ငွေလွှဲအမှတ်စဉ် သို့မဟုတ် ထပ်တူငွေလွှဲ ရှိမရှိ စစ်ဆေးချက် လိုအပ်သည်။'),
        );
        return;
      }
      const confirmed = fields.has('verifiedAll');
      const payload = {
        verifiedAmountMmk: Number(fields.get('amount')),
        receivedAt: timestamp(value(fields, 'receivedAt')),
        verifiedReference: reference || undefined,
        referenceUnavailableReviewed: !reference ? true : undefined,
        notes: value(fields, 'notes') || 'Verified against official receiving history',
        checklist: Object.fromEntries(checklistKeys.map((key) => [key, confirmed])),
      };
      setDialog({
        title: lang === 'en' ? 'Confirm payment approval' : 'ငွေပေးချေမှု အတည်ပြုရန်',
        description: lang === 'en'
          ? 'Verify that you received this transfer in the official account history before granting Premium access.'
          : 'ငွေလက်ခံရရှိကြောင်း အတည်ပြုပြီး အသုံးပြုခွင့် ပေးမည်လား။',
        summary: `${row.productSnapshot.name} · ${mmk(payload.verifiedAmountMmk, lang)}${reference ? ' · ' + reference : ''}`,
        confirmLabel: lang === 'en' ? 'Approve & grant access' : 'အတည်ပြုပြီး အသုံးပြုခွင့်ပေးမည်',
        onConfirm: () => { void act(action, payload, 'POST', shouldClaim); },
      });
    } else {
      void act(action, { feedback: value(fields, 'feedback') || undefined, notes: value(fields, 'notes') || undefined }, 'POST', shouldClaim);
    }
  }

  return <section className="register stack payment-review">
    <div><Button variant="ghost" onClick={close}>{copy.back}</Button></div>
    <div className="payment-review-heading">
      <h3 ref={heading} tabIndex={-1}>{row.productSnapshot.name} · {labels[row.status]}</h3>
      <p className="muted">{isReference ? copy.reference : copy.screenshot}{row.submittedAt && <> · {displayDate(row.submittedAt)}</>}</p>
    </div>
    <dl className="payment-facts">
      <div><dt>{copy.expected}</dt><dd>{mmk(row.amountExpectedMmk, lang)}</dd></div>
      <div><dt>{copy.transfer}</dt><dd>{row.claimedReference ? <code>{row.claimedReference}</code> : copy.missingRef}</dd></div>
      <div><dt>{copy.recipient}</dt><dd>{row.paymentMethod} · {row.recipient.displayName} · {row.recipient.maskedIdentifier}</dd></div>
      {!isReference && row.amountClaimedMmk != null && <div><dt>{lang === 'en' ? 'Claimed amount' : 'တင်ပြထားသည့် ငွေလွှဲပမာဏ'}</dt><dd>{mmk(row.amountClaimedMmk, lang)}</dd></div>}
      {!isReference && row.paymentDate && <div><dt>{lang === 'en' ? 'Reported transfer time' : 'ငွေလွှဲ အချိန်'}</dt><dd>{displayDate(row.paymentDate)}</dd></div>}
      {row.verifiedReference && <div><dt>{lang === 'en' ? 'Verified reference' : 'အတည်ပြုထားသည့် ငွေလွှဲအမှတ်စဉ်'}</dt><dd>{row.verifiedReference}</dd></div>}
      {Boolean(row.activeEntitlements?.length) && <div><dt>{lang === 'en' ? 'Active access' : 'လက်ရှိ အသုံးပြုခွင့်'}</dt><dd>{row.activeEntitlements?.map((item) => item.name + (item.expiresAt ? ' · ' + displayDate(item.expiresAt) : '')).join(', ')}</dd></div>}
    </dl>
    {open && own && <p className="notice">{copy.own}</p>}
    {open && !own && row.assignedReviewerId && row.assignedReviewerId !== actor && <p className="notice">{copy.other}</p>}
    {canClaim && <div><Button variant="outline" disabled={busy} onClick={() => void act('assign', {}, 'PATCH')}>{copy.claim}</Button></div>}
    {open && !own && !row.assignedReviewerId && !canClaim && <p className="notice">{copy.noClaim}</p>}
    {row.notes && <p>{row.notes}</p>}{row.customerFeedback && <p className="notice">{row.customerFeedback}</p>}
    {row.evidence.length > 0 && can('payment.review') && (row.assignedReviewerId === actor || can('admin.manage')) && <div className="actions">{row.evidence.map((item) =>
      <Button key={item.id} variant="outline" disabled={busy} onClick={async () => {
        setBusy(true); setError('');
        try { setPreview(URL.createObjectURL(await paymentEvidence(row.id, item.id))); }
        catch (error) { setError(message(error)); }
        finally { setBusy(false); }
      }}>{localize("ဖန်သားပြင်ပုံ")}{' · '}{displayDate(item.createdAt)}</Button>)}</div>}
    {preview && <div><img className="payment-preview" src={preview} alt={localize("ငွေလွှဲ ဖန်သားပြင်ပုံ")} /><Button variant="ghost" onClick={() => setPreview('')}>{localize("ပုံပိတ်ရန်")}</Button></div>}
    {canAct && <div className="actions">{[['approve', copy.approveAction], ['request-info', copy.requestInfo], ['hold', copy.hold], ['reject', copy.reject]]
      .filter(([key]) => Boolean(key && perm(key) && can(perm(key)!) && !(isReference && key === 'request-info') &&
        (key !== 'hold' || (isReference && !onHold)))).map(([key, label]) =>
        <Button key={key} variant={(action || 'approve') === key ? 'default' : 'outline'} disabled={busy} onClick={() => setAction(key!)}>{label}</Button>)}</div>}
    {canAct && action && <form className="inline-box stack" key={action} onSubmit={submit}>
      {action === 'approve' ? <>
        <p className="notice">{isReference ? copy.verify : localize("တရားဝင် လက်ခံသူ အကောင့်၏ ငွေဝင်မှတ်တမ်းကို ဖွင့်ပြီး စစ်ဆေးပါ။ ဖန်သားပြင်ပုံ တစ်ခုတည်းဖြင့် အတည်မပြုပါနှင့်။")}</p>
        <label>{localize("အတည်ပြု ငွေပမာဏ")}<input type="number" name="amount" defaultValue={row.amountExpectedMmk} required min="1" max="100000000" /></label>
        <label>{localize("လက်ခံချိန် (မြန်မာစံတော်ချိန်)")}<input type="datetime-local" name="receivedAt" defaultValue={yangonInputValue(row.paymentDate ?? row.submittedAt)} step="1" required /></label>
        <label>{localize("လက်ခံမှတ်တမ်း ငွေလွှဲအမှတ်စဉ်")}<input name="reference" defaultValue={row.claimedReference ?? ''} maxLength={80} required={isReference} /></label>
        {!isReference && <label className="check"><input type="checkbox" name="noReference" />{localize("အမှတ်စဉ် မရရှိပါ။ ပမာဏ၊ ရက်စွဲနှင့် အချိန်တူ အခြားမှတ်တမ်းများကို ထပ်မံတိုက်စစ်ပြီးပါပြီ။")}</label>}
        <label className="check"><input type="checkbox" name="verifiedAll" required />{lang === 'en'
          ? 'I verified the exact amount, reference, transfer time, and non-duplication in the official receiving history.'
          : 'လက်ခံသူ၏ တရားဝင် မှတ်တမ်းတွင် ငွေပမာဏ၊ ငွေလွှဲအမှတ်၊ အချိန်နှင့် ထပ်တူမရှိကြောင်း စစ်ဆေးအတည်ပြုပြီးပါပြီ။'}</label>
      </> : action === 'hold' ? <>
        <p className="notice">{copy.holdNotice}</p>
        <label>{copy.holdFeedback}<textarea name="feedback" maxLength={500} /></label>
      </> : <label>{localize("အသုံးပြုသူ မြင်ရမည့် အကြောင်းပြချက်")}<textarea name="feedback" maxLength={500} required /></label>}
      <label>{localize("စစ်ဆေးသူ မှတ်ချက်")}{action === 'approve' ? (lang === 'en' ? ' (optional)' : ' (ဖြည့်ရန် မလိုအပ်ပါ)') : ''}<textarea name="notes" maxLength={1500} /></label>
      <Button type="submit" disabled={busy}>{action === 'approve'
        ? (isReference ? copy.approve : localize("ငွေလက်ခံမှု အတည်ပြုပြီး အသုံးပြုခွင့်ပေးရန်")) : localize("စစ်ဆေးမှုရလဒ် သိမ်းရန်")}</Button>
    </form>}
    {error && <p role="alert" className="error">{localize(error)}</p>}
    <details className="payment-disclosure">
      <summary>{copy.details}</summary>
      <dl className="payment-facts">
        <div><dt>{lang === 'en' ? 'Learner account' : 'အကောင့်'}</dt><dd>{personLabel(row.user, row.userId)} <code className="muted text-xs">{row.userId}</code></dd></div>
        {row.assignedReviewerId && <div><dt>{lang === 'en' ? 'Assigned reviewer' : 'စစ်ဆေးသူ'}</dt><dd>{personLabel(row.reviewer, row.assignedReviewerId)}</dd></div>}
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
        {item.verifiedAmountMmk && <p>{mmk(item.verifiedAmountMmk, lang)} · {item.metadata?.receivedAt ? displayDate(String(item.metadata.receivedAt)) : '—'}</p>}
        {item.notes && <p>{item.notes}</p>}
        {typeof item.metadata?.customerNote === 'string' && <p>{item.metadata.customerNote}</p>}
      </article>)}
      <Paging offset={offset} next={history.next} set={setOffset} /></div>}
    </details>}
    <AdminDialog state={dialog} onClose={() => setDialog(null)} />
  </section>;
}

function PaymentQueue({ search, updateSearch }: QueueLocation) {
  const { lang, localize, formatDate: displayDate } = useI18n();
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
  const [error, setError] = useState('');
  useEffect(() => {
    if (picked) return;
    const controller = new AbortController();
    setError('');
    setData(undefined);
    void api<Queue>(query('/admin/payments', { ...filters, status, productId, offset: String(offset) }), { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setData(value); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setError(message(error)); });
    return () => controller.abort();
  }, [filters, status, productId, offset, picked]);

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
      setFilters(values);
      updateSearch({ record: undefined, offset: undefined, status: draftStatus, productId: draftProduct.trim() });
    }}>
      <div className="payment-filter-fields">
        <label>{copy.status}<select name="status" value={draftStatus} onChange={event => setDraftStatus(event.target.value)}><option value="">{copy.anyStatus}</option>
          {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>{copy.search}<input name="q" placeholder={copy.searchHint} /></label>
      </div>
      <details className="question-more-filters">
        <summary>{copy.filters}</summary>
        <div className="payment-detail">
        <label>{copy.source}<select name="source"><option value="">{copy.all}</option>
          <option value="ANDROID_REFERENCE">{copy.reference}</option><option value="SCREENSHOT">{copy.screenshot}</option>
        </select></label>
        <label>{localize("အစီအစဉ် UUID")}<input name="productId" value={draftProduct} onChange={event => setDraftProduct(event.target.value)} /></label><label>{localize("အသုံးပြုသူ UUID")}<input name="userId" /></label>
        <label>{localize("စစ်ဆေးသူ UUID")}<input name="reviewerId" /></label><label>{localize("ငွေလွှဲ အမှတ်စဉ်")}<input name="reference" /></label>
        <label>{localize("လွှဲထားသည့် ငွေပမာဏ")}<input type="number" min={1} name="amount" /></label>
        {[['paymentFrom', localize("လွှဲသည့် အစချိန်")], ['paymentTo', localize("လွှဲသည့် အဆုံးချိန်")],
          ['submittedFrom', localize("တင်သည့် အစချိန်")], ['submittedTo', localize("တင်သည့် အဆုံးချိန်")]].map(([key, label]) =>
          <label key={key}>{label} {localize("(မြန်မာစံတော်ချိန်)")}<input type="datetime-local" name={key} /></label>)}
              </div>
      </details>
      <div className="actions"><Button type="submit">{copy.search}</Button>
        <Button type="reset" variant="ghost" onClick={() => {
          setFilters({}); setDraftStatus(''); setDraftProduct('');
          updateSearch({ record: undefined, offset: undefined, status: undefined, productId: undefined });
        }}>{copy.reset}</Button></div>
    </form>
    <section className="register stack payment-queue"><h3>{copy.queue}</h3>
      {!data && !error && <p role="status">{copy.loading}</p>}
      {data?.items.length === 0 && <p>{copy.empty}</p>}
      {data?.items.map((row) => <button key={row.id} className="question-row payment-queue-row" onClick={() => updateSearch({ record: row.id })}>
        <span><strong>{row.productSnapshot.name}</strong>
          <span className="muted">{row.user ? personLabel(row.user) + ' · ' : ''}{row.source === 'ANDROID_REFERENCE' ? copy.reference : copy.screenshot}{row.claimedReference && <> · <code>{row.claimedReference}</code></>}</span></span>
        <span><strong>{mmk(row.amountClaimedMmk ?? row.amountExpectedMmk, lang)}</strong>
          <span className="muted">{row.submittedAt && displayDate(row.submittedAt)}</span></span>
        <span className="payment-queue-status">{labels[row.status]}</span>
      </button>)}
      <Paging offset={offset} next={data?.next} set={value => updateSearch({ offset: String(value), record: undefined })} />
    </section>
    </div>
    {!picked && error && <p role="alert" className="error">{localize(error)}</p>}
  </div>;
}

function PaymentRecord({ id, close, can, actor }: { id: string; close: () => void; can: (code: string) => boolean; actor: string }) {
  const { lang, localize } = useI18n();
  const copy = paymentSourceCopy[lang];
  const [payment, setPayment] = useState<Payment>();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void api<Payment>('/admin/payments/' + encodeURIComponent(id), { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) { setPayment(value); setError(''); } })
      .catch((error: unknown) => { if (!controller.signal.aborted) setError(message(error)); });
    return () => controller.abort();
  }, [id, revision]);
  if (payment && !error) {
    return <Review row={payment} can={can} actor={actor} close={close} changed={() => setRevision(key => key + 1)} />;
  }
  return <section className="register stack">
    <div><Button variant="ghost" onClick={close}>{copy.back}</Button></div>
    {error ? <p role="alert" className="error">{localize(error)}</p> : <p role="status">{copy.loading}</p>}
  </section>;
}

type Recipient = { provider: string; id: string; displayName: string; maskedIdentifier: string; isActive: boolean };
function Products({ subjects }: { subjects: Subject[] }) {
  const { lang, localize } = useI18n();
  const [rows, setRows] = useState<Product[]>();
  const [recipients, setRecipients] = useState<Recipient[]>([]);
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
  async function saveRecipient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError(''); setNotice('');
    try {
      await api('/admin/payment-recipients', { method: 'POST', body: {
        provider: value(form, 'provider'), displayName: value(form, 'name'), transferIdentifier: value(form, 'identifier'), isActive: form.has('active'),
        requestId: recipientRequest.current,
      } });
      recipientRequest.current = crypto.randomUUID();
      setNotice(lang === 'en' ? 'Saved.' : 'သိမ်းပြီးပါပြီ။'); setRevision((key) => key + 1);
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  async function toggleRecipient(row: Recipient) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api('/admin/payment-recipients/' + encodeURIComponent(row.id), {
        method: 'PATCH',
        body: { isActive: !row.isActive, requestId: crypto.randomUUID() },
      });
      setNotice(
        !row.isActive
          ? (lang === 'en' ? `Activated ${row.provider} recipient ${row.displayName}.` : `${row.provider} လက်ခံသူ ${row.displayName} ကို ဖွင့်လိုက်ပါပြီ။`)
          : (lang === 'en' ? `Deactivated ${row.provider} recipient ${row.displayName}.` : `${row.provider} လက်ခံသူ ${row.displayName} ကို ပိတ်လိုက်ပါပြီ။`),
      );
      setRevision((key) => key + 1);
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  return <div className="stack">
    {notice && <p role="status" className="notice">{localize(notice)}</p>}{error && <p role="alert" className="error">{localize(error)}</p>}
    <PremiumPackages
      rows={rows}
      subjects={subjects}
      onSave={(product) => {
        setRows((previous) => [...(previous ?? []).filter(({ id }) => id !== product.id), product]
          .sort((left, right) =>
            (left.sortOrder ?? 100) - (right.sortOrder ?? 100) ||
            (left.durationDays ?? Number.MAX_SAFE_INTEGER) - (right.durationDays ?? Number.MAX_SAFE_INTEGER) ||
            left.priceMmk - right.priceMmk ||
            left.sku.localeCompare(right.sku)));
      }}
      onReorder={(updated) => setRows(updated)}
    />
    <section className="register stack"><h3>{lang === 'en' ? 'Payment recipients' : 'ငွေလက်ခံသူများ'}</h3>
      {recipients.length > 0 && <ul className="recipient-list">{recipients.map((row) => <li className="recipient-row" key={row.id}>
        <div className="recipient-row-meta">
          <strong>{row.provider}</strong>
          <span>{row.displayName}</span>
          <code className="muted text-xs">{row.maskedIdentifier}</code>
          <span className={`recipient-pill ${row.isActive ? 'is-active' : ''}`}>
            {row.isActive ? localize("ဖွင့်ထားသည်") : localize("ပိတ်ထားသည်")}
          </span>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void toggleRecipient(row)}>
          {row.isActive
            ? (lang === 'en' ? 'Deactivate' : 'ပိတ်ရန်')
            : (lang === 'en' ? 'Activate' : 'ဖွင့်ရန်')}
        </Button>
      </li>)}</ul>}
      <form onChange={() => { recipientRequest.current = crypto.randomUUID(); }} className="stack" onSubmit={(event) => void saveRecipient(event)}>
        <label>{lang === 'en' ? 'Payment method' : 'ငွေပေးချေနည်း'}<select name="provider"><option>KPay</option><option>Wave</option></select></label>
        <label>{localize("လက်ခံသူအမည်")}<input name="name" required maxLength={120} /></label>
        <label>{lang === 'en' ? 'Recipient phone number' : 'လက်ခံသူ ဖုန်းနံပါတ်'}<input name="identifier" required pattern="09[0-9]{7,9}" /></label>
        <label className="check"><input name="active" type="checkbox" defaultChecked />{localize("ငွေလက်ခံရန် ဖွင့်ထားမည်")}</label>
        <Button type="submit" disabled={busy}>{localize("လက်ခံသူ သိမ်းရန်")}</Button>
      </form>
    </section>
  </div>;
}

function AccessDesk({ can, search, updateSearch }: { can: (code: string) => boolean; search: URLSearchParams; updateSearch: QueueLocation['updateSearch'] }) {
  const { lang, localize, formatDate: displayDate } = useI18n();
  const [data, setData] = useState<Page<Grant>>();
  const [offset, setOffset] = useState(0);
  const urlUserId = search.get('userId') ?? '';
  const urlQuery = search.get('q') ?? '';
  const [term, setTerm] = useState(urlQuery);
  const [draftTerm, setDraftTerm] = useState(urlUserId || urlQuery);
  useEffect(() => {
    setTerm(urlQuery);
    setDraftTerm(urlUserId || urlQuery);
  }, [urlUserId, urlQuery]);
  const [revision, setRevision] = useState(0);
  const [action, setAction] = useState<{ id: string; type: 'revoke' | 'extend'; requestId: string }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void api<Page<Grant>>(query('/admin/entitlements', {
      offset: String(offset),
      userId: urlUserId || undefined,
      q: !urlUserId && term ? term : undefined,
    }), { signal: controller.signal })
      .then(setData).catch((failure: unknown) => { if (!controller.signal.aborted) setError(message(failure)); });
    return () => controller.abort();
  }, [urlUserId, term, offset, revision]);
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
  return <section className="register stack"><h3>{localize("Premium အသုံးပြုခွင့်များ")}</h3>
    <form className="actions" onSubmit={(event) => {
      event.preventDefault();
      const next = draftTerm.trim();
      setOffset(0);
      setTerm(next);
      updateSearch({ userId: undefined, q: next || undefined });
      setRevision((key) => key + 1);
    }}><label>{lang === 'en' ? 'Learner name, email, or ID' : 'သင်ယူသူ အမည်၊ အီးမေးလ် သို့မဟုတ် ID'}
      <input name="q" value={draftTerm} onChange={(event) => setDraftTerm(event.target.value)}
        placeholder={lang === 'en' ? 'e.g. name or email@example.com' : 'ဥပမာ - အမည် သို့မဟုတ် အီးမေးလ်'} /></label>
      <Button type="submit">{localize("ရှာရန်")}</Button>
      {(urlUserId || term) && <Button type="button" variant="outline" onClick={() => {
        setDraftTerm(''); setTerm(''); setOffset(0); updateSearch({ userId: undefined, q: undefined });
      }}>{localize("အားလုံးပြရန်")}</Button>}
    </form>
    {error && <p role="alert" className="error">{localize(error)}</p>}
    {data?.items.map((row) => <article className="inline-box stack" key={row.id}>
      <strong>{row.name} · {localize(grantStatusLabels[row.status] ?? row.status)}</strong>
      <p>{localize(grantScopeLabels[row.scope] ?? row.scope)} {row.scopeKey} · {row.expiresAt ? displayDate(row.expiresAt) : localize("သက်တမ်းအကန့်အသတ်မရှိ")}</p>
      <p>{personLabel(row.user, row.userId)} <code className="muted text-xs">{row.userId}</code></p>
      {row.status !== 'REVOKED' && <div className="actions">
        {row.expiresAt && can('entitlement.extend') && <Button variant="outline" onClick={() => setAction({ id: row.id, type: 'extend', requestId: crypto.randomUUID() })}>{localize("သက်တမ်းတိုးရန်")}</Button>}
        {can('entitlement.revoke') && <Button variant="outline" onClick={() => setAction({ id: row.id, type: 'revoke', requestId: crypto.randomUUID() })}>{localize("အသုံးပြုခွင့် ရုပ်သိမ်းရန်")}</Button>}
      </div>}
      {action?.id === row.id && <form className="stack" onSubmit={(event) => void save(event)}>
        <label>{localize("အကြောင်းပြချက်")}<textarea name="reason" required maxLength={500} /></label>
        {action.type === 'extend' && <label>{localize("တိုးမည့် ရက်")}<input type="number" name="days" required min="1" max="3650" /></label>}
        <label className="check"><input type="checkbox" required name="confirmed" />{localize("ပြောင်းလဲမှုကို အတည်ပြုသည်။")}</label>
        <div className="actions"><Button type="submit" disabled={busy}>{localize("အတည်ပြုရန်")}</Button><Button variant="ghost" onClick={() => setAction(undefined)}>{localize("မလုပ်တော့ပါ")}</Button></div>
      </form>}
    </article>)}
    <Paging offset={offset} next={data?.next} set={setOffset} />
  </section>;
}

function PaymentAuditDesk() {
  const { lang, localize, formatDate: displayDate } = useI18n();
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<Page<Audit>>();
  const [error, setError] = useState('');
  const [evidence, setEvidence] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void api<Page<Audit>>('/admin/payment-audit?offset=' + offset, { signal: controller.signal }).then(setPage)
      .catch((failure: unknown) => { if (!controller.signal.aborted) setError(message(failure)); });
    return () => controller.abort();
  }, [offset, revision]);
  function purge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetId = evidence.trim() || undefined;
    setDialog({
      title: lang === 'en' ? 'Confirm legacy screenshot cleanup' : 'ဖန်သားပြင်ပုံဟောင်းများ ရှင်းလင်းရန်',
      description: targetId
        ? (lang === 'en' ? 'Delete the selected payment screenshot?' : 'ရွေးထားသော ဖန်သားပြင်ပုံကို ဖျက်မည်လား။')
        : (lang === 'en' ? 'Purge expired payment screenshots?' : 'သိမ်းဆည်းကာလ ကုန်သော ပုံများကို ရှင်းမည်လား။'),
      summary: targetId,
      confirmLabel: lang === 'en' ? 'Delete screenshots' : 'ဖျက်မည်',
      tone: 'destructive',
      onConfirm: () => {
        setBusy(true); setError('');
        void api('/admin/payment-evidence/purge', { method: 'POST', body: { evidenceId: targetId, confirmed: true } })
          .then(() => { setEvidence(''); setOffset(0); setRevision((key) => key + 1); })
          .catch((failure) => setError(message(failure)))
          .finally(() => setBusy(false));
      },
    });
  }
  return <section className="register stack">
    <h3>{localize("ငွေပေးချေမှု စီမံမှု မှတ်တမ်း")}</h3>
    <details className="detail-disclosure"><summary>{lang === 'en' ? 'Legacy screenshot cleanup' : 'ဖန်သားပြင်ပုံဟောင်းများ ရှင်းရန်'}</summary>
    <form className="stack" onSubmit={purge}>
      <label>{localize("သီးသန့် ဖျက်ရန် ဖန်သားပြင်ပုံ UUID (သိမ်းဆည်းကာလကုန်သော ပုံများအတွက် ချန်ထားပါ)")}{' '}<input value={evidence} onChange={(event) => setEvidence(event.target.value)} />
      </label>
      <Button variant="outline" type="submit" disabled={busy}>{localize("ဖန်သားပြင်ပုံ ရှင်းရန်")}</Button>
    </form>
    </details>
    {error && <p className="error" role="alert">{localize(error)}</p>}
    {page?.items.map((row) => <article className="inline-box" key={row.id}>
      <p><strong>{row.action}</strong> · {displayDate(row.createdAt)}</p>
      <p>{row.entityId} · {row.actorId}</p>
      {row.metadata != null && <details><summary>{localize("မှတ်တမ်းအသေးစိတ်")}</summary><pre className="payment-audit-meta">{JSON.stringify(row.metadata, null, 2)}</pre></details>}
    </article>)}
    <Paging offset={offset} next={page?.next} set={setOffset} />
    <AdminDialog state={dialog} onClose={() => setDialog(null)} />
  </section>;
}

export function PaymentDesk({ can, actor, subjects, search, updateSearch }: QueueLocation & { can: (code: string) => boolean; actor: string; subjects: Subject[] }) {
  const { lang } = useI18n();
  const english = lang === 'en';
  const tabs = [
    { key: 'queue', label: english ? 'Reviews' : 'စစ်ဆေးမှုများ', allowed: can('payment.read') },
    { key: 'sales', label: salesCopy[lang].title, allowed: can('payment.read') && can('admin.manage') },
    { key: 'products', label: english ? 'Packages and recipients' : 'အစီအစဉ်နှင့် လက်ခံသူ', allowed: can('product.manage') },
    { key: 'entitlements', label: english ? 'Access grants' : 'အသုံးပြုခွင့်', allowed: can('entitlement.read') && can('admin.manage') },
    { key: 'audit', label: english ? 'Audit log' : 'စီမံမှု မှတ်တမ်း', allowed: can('payment.audit.read') && can('admin.manage') },
  ].filter((item) => item.allowed);
  const tab = tabs.find(({ key }) => key === search.get('view'))?.key ?? tabs[0]?.key;
  const record = (tab === 'queue' || tab === 'sales') ? search.get('record') : null;
  return <section className="stack">
    {tabs.length > 1 && <div className="desk-tabs" role="group" aria-label={english ? 'Payment sections' : 'ငွေပေးချေမှု'}>
      {tabs.map(({ key, label }) =>
        <button type="button" key={key} aria-current={tab === key ? 'page' : undefined}
          onClick={() => updateSearch({ view: key, record: undefined })}>{label}</button>)}
    </div>}
    {record && <PaymentRecord key={record} id={record} can={can} actor={actor} close={() => updateSearch({ record: undefined })} />}
    {tab === 'queue' && <PaymentQueue search={search} updateSearch={updateSearch} />}
    {tab === 'sales' && !record && <PaymentSales search={search} updateSearch={updateSearch} />}
    {tab === 'products' && can('product.manage') && <Products subjects={subjects} />}
    {tab === 'entitlements' && can('entitlement.read') && can('admin.manage') && <AccessDesk can={can} search={search} updateSearch={updateSearch} />}
    {tab === 'audit' && can('payment.audit.read') && can('admin.manage') && <PaymentAuditDesk />}
  </section>;
}
