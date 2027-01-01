import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import type { Database } from '../src/database';
import { OfflineCursors } from '../src/offline-cursors';
import { Payments } from '../src/payments';
import { Entitlements } from '../src/entitlements';
import { entitlementQuery, product, productReorder, recipient, recipientUpdate } from '../src/payment-contracts';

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

it('supports toggling recipient status and deactivating sibling accounts for the same provider', async () => {
  const actor = randomUUID();
  const kpayA = { id: randomUUID(), provider: 'KPay', displayName: 'A', maskedIdentifier: '••••0001', isActive: false };
  const requestId = randomUUID();
  expect(recipientUpdate.safeParse({ isActive: true, requestId }).success).toBe(true);
  expect(recipientUpdate.safeParse({ isActive: true, displayName: '', requestId }).success).toBe(false);

  const updateMany = vi.fn().mockResolvedValue({ count: 1 });
  const update = vi.fn().mockImplementation(async ({ data }) => ({ ...kpayA, isActive: data.isActive }));
  const auditCreate = vi.fn();
  const db = {
    serializable: (work: (tx: Database) => unknown) => work(db),
    userRole: { findMany: async () => [{ roleCode: 'SUPER_ADMIN', role: { permissions: [{ permissionCode: 'product.manage' }] } }] },
    paymentAuditLog: { findUnique: async () => null, create: auditCreate },
    paymentRecipientAccount: {
      findUnique: async ({ where }: { where: { id: string } }) => (where.id === kpayA.id ? kpayA : null),
      findUniqueOrThrow: async () => ({ ...kpayA, isActive: true }),
      update,
      updateMany,
    },
  } as unknown as Database;

  const service = new Payments(db, {} as never, { now: async () => new Date() } as never, {} as never, new OfflineCursors(db));
  const updated = await service.updateRecipient(actor, kpayA.id, { isActive: true, requestId });
  expect(updated.isActive).toBe(true);
  expect(updateMany).toHaveBeenCalledWith({
    where: { provider: 'KPay', id: { not: kpayA.id }, isActive: true },
    data: { isActive: false, updatedBy: actor },
  });
  expect(auditCreate).toHaveBeenCalledTimes(1);
});

it('accepts name/email search q in entitlementQuery and Entitlements.list', async () => {
  expect(entitlementQuery.parse({ q: 'aye@example.com' }).q).toBe('aye@example.com');
  const findMany = vi.fn().mockResolvedValue([]);
  const db = { userEntitlement: { findMany } } as unknown as Database;
  const service = new Entitlements(db, { now: async () => new Date() } as never);

  await service.list(undefined, 0, 'aye@example.com');
  expect(findMany.mock.calls[0]![0].where).toEqual({
    user: {
      is: {
        OR: [
          { email: { contains: 'aye@example.com', mode: 'insensitive' } },
          { displayName: { contains: 'aye@example.com', mode: 'insensitive' } },
          { username: { contains: 'aye@example.com', mode: 'insensitive' } },
        ],
      },
    },
  });

  const userId = randomUUID();
  await service.list(userId, 0, 'ignored');
  expect(findMany.mock.calls[1]![0].where).toEqual({ userId });
});

it('orders premium packages by sortOrder and supports reordering without duplicates', async () => {
  const actor = randomUUID();
  const idA = randomUUID();
  const idB = randomUUID();
  const idC = randomUUID();

  expect(product.parse({
    sku: 'M1', name: '1 Month', priceMmk: 3000, durationDays: 30,
    scope: 'ALL', scopeKey: null, descriptionMm: 'MM', descriptionEn: 'EN', isActive: true,
  }).sortOrder).toBe(100);
  expect(productReorder.safeParse({ orderedIds: [idA, idA] }).success).toBe(false);
  expect(productReorder.safeParse({ orderedIds: [idA, idB, idC] }).success).toBe(true);

  const findMany = vi.fn().mockImplementation(async ({ where }: { where?: { id?: { in: string[] } } }) => {
    if (where?.id?.in) return where.id.in.map((id) => ({ id }));
    return [
      { id: idB, sku: 'M1', sortOrder: 10, image: null },
      { id: idC, sku: 'M3', sortOrder: 20, image: null },
      { id: idA, sku: 'M13', sortOrder: 30, image: null },
    ];
  });
  const update = vi.fn().mockResolvedValue({});
  const auditCreate = vi.fn();
  const db = {
    serializable: (work: (tx: Database) => unknown) => work(db),
    userRole: { findMany: async () => [{ roleCode: 'SUPER_ADMIN', role: { permissions: [{ permissionCode: 'product.manage' }] } }] },
    premiumProduct: { findMany, update },
    paymentAuditLog: { create: auditCreate },
  } as unknown as Database;
  const service = new Payments(db, {} as never, { now: async () => new Date() } as never, {} as never, new OfflineCursors(db));

  await service.products(false);
  expect(findMany.mock.calls[0]![0].orderBy).toEqual([
    { sortOrder: 'asc' },
    { durationDays: { sort: 'asc', nulls: 'last' } },
    { priceMmk: 'asc' },
    { sku: 'asc' },
  ]);

  const reordered = await service.reorderProducts(actor, [idB, idC, idA]);
  expect(update.mock.calls.map(([args]) => [args.where.id, args.data.sortOrder])).toEqual([
    [idB, 10],
    [idC, 20],
    [idA, 30],
  ]);
  expect(reordered.map((row) => row.id)).toEqual([idB, idC, idA]);
  expect(auditCreate).toHaveBeenCalledTimes(1);
});
