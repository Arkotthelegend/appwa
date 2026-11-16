export type Product = {
  id: string; version: number; sku: string; name: string; descriptionMm: string; descriptionEn: string;
  priceMmk: number; durationDays: number | null; scope: 'ALL' | 'SUBJECT' | 'PACK'; scopeKey: string | null;
};
export type PaymentStatus = 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'MORE_INFO_REQUIRED' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type Submission = {
  id: string; status: PaymentStatus; productId: string; productSnapshot: Product; amountExpectedMmk: number;
  amountClaimedMmk: number | null; createdAt: string; customerFeedback: string | null;
  recipient: { displayName: string; transferIdentifier: string };
  evidence: { id: string; createdAt: string }[];
};
export const statusText: Record<PaymentStatus, string> = {
  DRAFT: 'မူကြမ်း', SUBMITTED: 'စစ်ဆေးရန် တင်ပြီး', UNDER_REVIEW: 'စစ်ဆေးနေသည်',
  MORE_INFO_REQUIRED: 'ဖြည့်စွက်ရန် လိုအပ်သည်', APPROVED: 'အတည်ပြုပြီး', REJECTED: 'ပယ်ချပြီး', CANCELLED: 'ပယ်ဖျက်ပြီး',
};
export const money = (amount: number) => new Intl.NumberFormat('my-MM').format(amount) + ' ကျပ်';
export const date = (value: string) => new Intl.DateTimeFormat('my-MM', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Yangon',
}).format(new Date(value));

// The form explicitly asks for Myanmar time, even when the browser is in another zone.
export function transferTime(value: string) {
  const time = new Date(value + ':00+06:30');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || !Number.isFinite(time.getTime())) {
    throw new Error('ငွေလွှဲခဲ့သည့် ရက်စွဲနှင့် အချိန်ကို စစ်ဆေးပါ။');
  }
  return time.toISOString();
}

export function evidenceForm(fields: FormData, requestId: string, amendment: boolean) {
  const text = (key: string) => String(fields.get(key) ?? '').trim();
  const screenshot = fields.get('screenshot');
  if (!(screenshot instanceof File) || !screenshot.size || screenshot.size > 5 * 1024 * 1024 ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(screenshot.type)) {
    throw new Error('၅ MB အောက်ရှိ JPEG၊ PNG သို့မဟုတ် WebP ပုံကို ရွေးပါ။');
  }
  const amount = Number(text('amount'));
  if (!amendment && (!Number.isInteger(amount) || amount < 1 || amount > 100_000_000 || !fields.has('confirmed'))) {
    throw new Error('ငွေပမာဏကို စစ်ဆေးပြီး အချက်အလက်များကို အတည်ပြုပါ။');
  }
  if (amendment && !text('notes')) throw new Error('ဖြည့်စွက်အချက်အလက် ထည့်ပါ။');
  const details = amendment ? { requestId, notes: text('notes') } : {
    requestId, amountClaimedMmk: amount, paymentDate: transferTime(text('paidAt')), confirmed: true,
    claimedReference: text('reference') || undefined, senderName: text('sender') || undefined,
    senderPhoneLast4: text('phone') || undefined, notes: text('notes') || undefined,
  };
  const payload = new FormData();
  payload.set('details', JSON.stringify(details));
  payload.set('screenshot', screenshot);
  return payload;
}
