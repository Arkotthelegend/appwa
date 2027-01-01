import { z } from 'zod';
import { id } from './contracts';

const line = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\p{Cc}\p{Cf}]+$/u);
const note = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\u0000]+$/u);
const mmk = z.number().int().min(1).max(100_000_000);
export const packCode = z.string().regex(/^[A-Z0-9_]{2,48}$/);
const scopeKey = z.union([id, packCode]).nullable();
export const scopeFields = z.strictObject({ scope: z.enum(['ALL', 'SUBJECT', 'PACK']), scopeKey }).superRefine((value, ctx) => {
  const valid = value.scope === 'ALL' ? value.scopeKey === null :
    (value.scope === 'SUBJECT' ? id : packCode).safeParse(value.scopeKey).success;
  if (!valid) ctx.addIssue({ code: 'custom', path: ['scopeKey'], message: 'Choose a valid scope identifier' });
});
export const snapshot = scopeFields.safeExtend({
  name: line(120), sku: packCode, durationDays: z.number().int().min(1).max(3650).nullable(),
  descriptionMm: note(1000), descriptionEn: note(1000), priceMmk: mmk,
});
export const product = snapshot.safeExtend({
  sortOrder: z.number().int().min(0).max(9999).default(100),
  isActive: z.boolean(),
  removeImage: z.literal(true).optional(),
});
export const productUpdate = product.safeExtend({ version: z.number().int().positive() });
export const productReorder = z.strictObject({
  orderedIds: z.array(id).min(1).max(250),
}).refine((value) => new Set(value.orderedIds).size === value.orderedIds.length, {
  path: ['orderedIds'],
  message: 'Duplicate package IDs are not allowed',
});
export const draft = z.strictObject({ productId: id, requestId: id, version: z.number().int().positive() });
const timestamp = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const reference = line(80).transform((value) => value.normalize('NFKC').toUpperCase().replace(/[\s-]/gu, ''))
  .pipe(z.string().regex(/^[A-Z0-9]{4,80}$/));
export const androidReference = draft.extend({ claimedReference: reference, quote: z.string().min(1).max(24000).optional() });
export const paymentQuote = z.strictObject({ productId: id, version: z.number().int().positive(), recipientId: id, snapshot });
const boundedDate = timestamp.refine((value) => value.getTime() <= Date.now() + 300_000, 'Enter a transfer time that has already passed');
export const upload = z.strictObject({
  requestId: id, amountClaimedMmk: mmk, claimedReference: reference.optional(), paymentDate: boundedDate,
  senderName: line(80).optional(), senderPhoneLast4: z.string().regex(/^\d{4}$/).optional(), notes: note(1000).optional(),
  confirmed: z.literal(true),
});
export const amend = z.strictObject({ requestId: id, notes: note(1000) });
export const cancellation = z.strictObject({ requestId: id });
export const assignment = cancellation.extend({ reviewerId: id.optional() });
export const decision = cancellation.extend({ feedback: note(500), notes: note(1500).optional() });
export const hold = cancellation.extend({ feedback: note(500).optional(), notes: note(1500).optional() });
export const approval = cancellation.extend({
  verifiedReference: reference.optional(), verifiedAmountMmk: mmk, receivedAt: boundedDate,
  notes: note(1500), checklist: z.strictObject({
    recipientHistory: z.literal(true), amountMatches: z.literal(true), submissionMatches: z.literal(true),
    priorUseChecked: z.literal(true), discrepanciesResolved: z.literal(true),
  }),
  referenceUnavailableReviewed: z.literal(true).optional(),
}).refine((value) => value.verifiedReference || value.referenceUnavailableReviewed, {
  path: ['verifiedReference'], message: 'Record a verified reference or confirm the expanded duplicate review',
});
export const entitlementChange = cancellation.extend({ reason: note(500), confirmed: z.literal(true) });
export const entitlementExtension = entitlementChange.extend({ days: z.number().int().min(1).max(3650) });
const offset = z.coerce.number().int().min(0).max(10_000).default(0);
export const pages = z.strictObject({ offset });
export const salesQuery = z.strictObject({
  period: z.enum(['month', 'previous', 'all', 'custom']).default('month'),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  productId: id.optional(),
  offset: z.coerce.number().int().min(0).max(2_147_483_620).default(0),
  summary: z.literal('1').optional(),
}).refine(({ period, from, to }) => period === 'custom' ? !!from && !!to && from <= to : !from && !to,
  { path: ['from'], message: 'Choose a valid start and end date for a custom period' });
export const paymentStatuses = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'ON_HOLD', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
export const paymentSources = ['SCREENSHOT', 'ANDROID_REFERENCE'] as const;
export const queue = pages.extend({
  status: z.enum(paymentStatuses).optional(), source: z.enum(paymentSources).optional(), productId: id.optional(),
  userId: id.optional(), reviewerId: id.optional(),
  reference: reference.optional(), amount: z.coerce.number().pipe(mmk).optional(), q: line(100).optional(),
  paymentFrom: timestamp.optional(), paymentTo: timestamp.optional(), submittedFrom: timestamp.optional(), submittedTo: timestamp.optional(),
});
export const entitlementQuery = pages.extend({ userId: id.optional(), q: line(100).optional() });
export const recipient = z.strictObject({
  provider: z.enum(['KPay', 'Wave']).default('KPay'),
  displayName: line(120), transferIdentifier: z.string().regex(/^09\d{7,9}$/), isActive: z.boolean(), requestId: id,
});
export const recipientUpdate = z.strictObject({
  isActive: z.boolean(),
  displayName: line(120).optional(),
  requestId: id,
});
export const classification = z.strictObject({ isPremium: z.boolean(), premiumPackCode: packCode.nullable() })
  .refine((value) => value.isPremium || !value.premiumPackCode, 'Pack membership requires premium classification');
export const ticket = cancellation.extend({ category: z.enum(['ACCOUNT', 'ACCESS', 'REVIEW', 'APP']), message: note(1000) });
export const ticketReply = cancellation.extend({ response: note(1000) });
