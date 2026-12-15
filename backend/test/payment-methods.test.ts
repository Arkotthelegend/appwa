import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import type { Database } from '../src/database';
import { OfflineCursors } from '../src/offline-cursors';
import { Payments } from '../src/payments';
import { recipient } from '../src/payment-contracts';

it('keeps legacy options on KPay and binds Wave submissions to the signed Wave recipient', async () => {
  const owner = randomUUID();
  const product = { id: randomUUID(), version: 1, sku: 'PLAN', name: 'Plan', priceMmk: 3000,
    scope: 'ALL', scopeKey: null, durationDays: 30, descriptionEn: 'Plan', descriptionMm: 'Plan', image: null };
  const fields = { displayName: 'Fixture', transferIdentifier: '0900000000', isActive: true, requestId: randomUUID() };
  expect(recipient.parse(fields).provider).toBe('KPay');
  expect(recipient.safeParse({ ...fields, provider: 'Other' }).success).toBe(false);
  const accounts = ['KPay', 'Wave'].map(provider => ({ ...fields, provider, id: randomUUID() }));
  const create = vi.fn(({ data }) => ({ ...data, id: randomUUID() }));
  const db = {
    serializable: (work: (tx: Database) => unknown) => work(db),
    premiumProduct: { findMany: () => [product] },
    paymentRecipientAccount: {
      findFirst: ({ where }: { where: { provider: string } }) => accounts.find(a => a.provider === where.provider),
      findUniqueOrThrow: ({ where }: { where: { id: string } }) => accounts.find(a => a.id === where.id),
    },
    userEntitlement: { findMany: () => [], findFirst: () => null },
    offlineSigningKey: { findUniqueOrThrow: () => ({ secret: randomUUID() }) },
    paymentSubmission: { findUnique: () => null, count: () => 0, create },
    paymentReviewEvent: { create: vi.fn() }, paymentAuditLog: { create: vi.fn() },
  } as unknown as Database;
  const service = new Payments(db, {} as never, { now: async () => new Date() } as never, {} as never, new OfflineCursors(db));
  const options = await service.referenceOptions(owner);
  expect(options.recipient?.id).toBe(accounts[0]!.id);
  expect(options.waveRecipient?.id).toBe(accounts[1]!.id);
  const choice = options.products[0]!;
  for (const [index, quote] of [choice.quote, choice.waveQuote].entries()) {
    const input = { productId: product.id, version: 1, requestId: randomUUID(), claimedReference: 'TEST1234', quote: quote! };
    await expect(service.submitReference(randomUUID(), input)).rejects.toMatchObject({ status: 409 });
    const result = await service.submitReference(owner, input);
    expect(result.paymentMethod).toBe(accounts[index]!.provider);
    expect(create.mock.calls[index]![0].data.recipientId).toBe(accounts[index]!.id);
  }
});
