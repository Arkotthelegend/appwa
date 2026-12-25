import { expect, test } from '@playwright/test';

const id = '4bb80a35-3623-4ee4-bcf1-fa38d5175c26';
const reviewerId = 'f2b40a95-467d-40ee-983d-950195d41a6a';
const productId = 'abe977c3-e2be-43d6-b623-2bc56e11a113';
const evidenceId = 'a05b8a35-3623-4ee4-bcf1-fa38d5175c29';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+k22kAAAAASUVORK5CYII=', 'base64');
const product = { id: productId, version: 1, sku: 'TEST_30D', name: 'သင်္ချာ Premium', descriptionMm: 'မေးခွန်းများကို လေ့ကျင့်ပါ။',
  priceMmk: 3000, durationDays: 30, scope: 'ALL', scopeKey: null };
const createdAt = '2025-08-15T03:00:00.000Z';
const submission = { id, userId: productId, productId, status: 'DRAFT', productSnapshot: product, amountExpectedMmk: 3000,
  amountClaimedMmk: 3000, createdAt, submittedAt: createdAt, paymentDate: createdAt, evidence: [],
  recipient: { displayName: 'စမ်းသပ် လက်ခံသူ', transferIdentifier: '09123456789', maskedIdentifier: '••••6789' } };

async function firebase(page) {
  await page.route('https://identitytoolkit.googleapis.com/**', async (route) => {
    const body = route.request().postDataJSON();
    const part = Buffer.from(JSON.stringify({ sub: 'fixture', iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600, auth_time: Math.floor(Date.now() / 1000) })).toString('base64url');
    await route.fulfill({ json: { localId: 'fixture', email: body?.email ?? 'test@example.invalid',
      idToken: 'fixture.' + part + '.signature', refreshToken: 'fixture', expiresIn: '3600', users: [
        { localId: 'fixture', email: 'test@example.invalid', emailVerified: true, providerUserInfo: [{ providerId: 'password' }] },
      ] } });
  });
}

async function api(page, handler) {
  await page.route('http://127.0.0.1:5199/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: {
        'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type',
        'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
      } });
      return;
    }
    if (url.pathname !== '/v1/products') expect(request.headers().authorization).toMatch(/^Bearer fixture\./);
    const response = await handler(url, request);
    await route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, ...response });
  });
}

async function login(page, port, label = 'အကောင့်ဝင်ရန်') {
  await page.goto('http://127.0.0.1:' + port);
  await page.locator('[name=email]').fill('test@example.invalid');
  await page.locator('[name=password]').fill('fixture-password');
  await page.getByRole('button', { name: label, exact: true }).click();
}

test('admin overview shows account totals and opens a filterable account directory', async ({ page }) => {
  const admin = { id: reviewerId, createdAt, displayName: 'Test Administrator',
    email: 'administrator@example.invalid', roles: [{ roleCode: 'ADMIN' }] };
  const learner = { id, createdAt, displayName: 'Test Learner', email: 'learner@example.invalid', roles: [] };
  await firebase(page);
  await api(page, (url) => {
    if (url.pathname === '/v1/me') return { json: { id: reviewerId, permissions: ['admin:read', 'admin.manage'] } };
    if (url.pathname === '/v1/admin/catalog' || url.pathname === '/v1/admin/roles') return { json: [] };
    if (url.pathname === '/v1/admin/dashboard') return { json: { published: 0, drafts: 0, awaitingReview: 0,
      recent: [], openReports: null, assigned: { explanations: 0, reports: 0 },
      accountActivity: { totalUsers: 52, totalAdmins: 1, dailyOnlineUsers: 12, day: '2026-11-19' } } };
    if (url.pathname === '/v1/admin/users') {
      const page = Number(url.searchParams.get('page'));
      const pageSize = Number(url.searchParams.get('pageSize'));
      const filtered = url.searchParams.has('q') || url.searchParams.has('admins');
      const items = url.searchParams.get('admins') === 'true' || page === 2 ? [admin] : [learner];
      return { json: { items, page, pageSize, total: filtered ? 1 : pageSize + 1, totalPages: filtered ? 1 : 2 } };
    }
    return { status: 404, json: {} };
  });
  await login(page, 5173);
  await page.getByRole('button', { name: 'English', exact: true }).click();
  const summary = page.getByRole('region', { name: 'Account activity' });
  await expect(summary.locator('dt')).toHaveText(['Total accounts', 'Total administrators', 'Online today']);
  await expect(summary.locator('dd')).toHaveText(['52', '1', '12']);
  await expect(summary.getByText('Nov 19, 2026', { exact: false })).toBeVisible();
  await summary.getByRole('button', { name: 'View accounts' }).click();
  await expect(page.getByText(learner.email)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Payments', exact: true })).toHaveCount(0);
  await page.getByText('Manage role', { exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'New role' }).locator('option')).toHaveText(['Choose a role', 'Admin']);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByText(admin.email)).toBeVisible();
  await expect(page.getByText('Manage role', { exact: true })).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Search by name or email' }).fill(learner.email);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByText(learner.email)).toBeVisible();
  await expect(page.getByText(admin.email)).toHaveCount(0);
  await expect(page).toHaveURL(/desk=people&q=learner%40example.invalid$/);
  await page.getByRole('button', { name: 'Clear search' }).click();
  const filter = page.getByRole('button', { name: 'Administrators only' });
  await filter.click();
  await expect(page).toHaveURL(/desk=people&admins=true$/);
  await expect(page.getByRole('heading', { name: admin.displayName })).toBeVisible();
  await expect(page.getByText(learner.email)).toHaveCount(0);
  await page.reload();
  await expect(filter).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(admin.email)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.goBack();
  await expect(page.getByText(learner.email)).toBeVisible();
});

test('support staff publish a FAQ and disable AI routing from the existing admin desk', async ({ page }) => {
  let faq;
  let enabled = true;
  await firebase(page);
  await api(page, (url, request) => {
    const { pathname } = url;
    if (pathname === '/v1/me') return { json: { id: reviewerId, permissions: ['admin:read', 'support.manage'] } };
    if (pathname === '/v1/admin/catalog') return { json: [] };
    if (pathname === '/v1/admin/dashboard') return { json: { published: 0, drafts: 0, awaitingReview: 0,
      recent: [], openReports: null, assigned: { explanations: 0, reports: 0 },
      accountActivity: { totalUsers: 52, totalAdmins: 1, dailyOnlineUsers: 12, day: '2026-11-19' } } };
    if (pathname === '/v1/admin/support/tickets') return { json: { items: [], next: null } };
    if (pathname === '/v1/admin/support/staff') return { json: [{ id: reviewerId }] };
    if (pathname === '/v1/admin/support/faqs' && request.method() === 'POST') {
      faq = { ...request.postDataJSON(), id, version: 1, status: 'DRAFT', legacyKey: null, updatedAt: createdAt };
      return { status: 201, json: faq };
    }
    if (pathname === '/v1/admin/support/faqs') return { json: { items: faq ? [faq] : [], next: null } };
    if (pathname === '/v1/admin/support/faqs/' + id) {
      const body = request.postDataJSON();
      expect(body.version).toBe(faq.version);
      faq = { ...faq, ...body, version: faq.version + 1 };
      return { json: faq };
    }
    if (pathname === '/v1/admin/support/ai-usage') return { json: {
      enabled, configured: true, provider: 'mock', model: 'fixture', cooldownUntil: null,
      dailyLimit: 150, attempts: { TIMEOUT: 1 }, messages: { FAQ: 2 },
    } };
    if (pathname === '/v1/admin/support/ai-settings') {
      enabled = request.postDataJSON().enabled;
      return { json: { enabled } };
    }
    return { status: 404, json: {} };
  });
  await login(page, 5173);
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Account activity' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'View accounts' })).toHaveCount(0);
  await page.getByRole('navigation').getByRole('link', { name: 'Support Desk', exact: true }).click();
  await page.getByRole('button', { name: 'Knowledge base', exact: true }).click();
  await page.getByRole('button', { name: 'New FAQ' }).click();
  await page.getByLabel('Question', { exact: true }).fill('How do I open the offline library?');
  await page.getByLabel('Answer', { exact: true }).fill('Open Offline Library in Reed.');
  await page.getByLabel('Keywords (comma separated)').fill('offline, library');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.getByRole('button', { name: 'Published', exact: true }).click();
  await expect(page.getByText('Published', { exact: false }).last()).toBeVisible();
  expect(faq).toMatchObject({ status: 'PUBLISHED', language: 'en', keywords: ['offline', 'library'] });
  await page.getByRole('button', { name: 'AI settings', exact: true }).click();
  await page.getByRole('button', { name: 'Load statistics' }).click();
  await expect(page.getByText('TIMEOUT', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Disable AI assistance' }).click();
  await expect(page.getByRole('button', { name: 'Enable AI assistance' })).toBeVisible();
  expect(enabled).toBe(false);
});

test('support inbox filters safely and restores a ticket after reload and Back', async ({ page }) => {
  const first = { id, category: 'APP', message: 'A downloaded result is missing', createdAt, status: 'OPEN', assignedToId: null };
  const mine = { ...first, id: evidenceId, message: 'An offline pack has stalled', assignedToId: reviewerId };
  let finish;
  let allowMine = false;
  const delay = new Promise(resolve => { finish = resolve; });
  await firebase(page);
  await api(page, async (url) => {
    if (url.pathname === '/v1/me') return { json: { id: reviewerId, permissions: ['admin:read', 'support.manage'] } };
    if (url.pathname === '/v1/admin/catalog') return { json: [] };
    if (url.pathname === '/v1/admin/dashboard') return { json: { published: 0, drafts: 0, awaitingReview: 0,
      recent: [], openReports: null, assigned: { explanations: 0, reports: 0 } } };
    if (url.pathname === '/v1/admin/support/tickets') {
      if (url.searchParams.get('assignment') === 'mine') {
        if (!allowMine) await delay;
        return { json: { items: [mine], next: null } };
      }
      return { json: { items: [first], next: null } };
    }
    if (url.pathname === '/v1/admin/support/tickets/' + mine.id) return { json: { ...mine, userId: productId,
      response: null, version: 1, access: 'FREE', reviewStatus: null } };
    if (url.pathname === '/v1/admin/support/staff') return { json: [{ id: reviewerId }] };
    return { status: 404, json: {} };
  });
  await login(page, 5173);
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Support Desk', exact: true }).click();
  await expect(page.getByText(first.message)).toBeVisible();
  await page.getByRole('combobox', { name: 'Assigned to', exact: true }).selectOption('mine');
  try {
    await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toBeVisible();
    await expect(page.getByText(first.message)).toHaveCount(0);
  } finally {
    allowMine = true;
    finish();
  }
  await expect(page.getByRole('status').filter({ hasText: 'Tickets shown 1' })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(mine.message) }).click();
  const detail = page.getByRole('region', { name: 'Ticket details' });
  await expect(detail.getByText(mine.message)).toBeVisible();
  await expect(page).toHaveURL(new RegExp('assignment=mine.*record=' + mine.id));
  await page.reload();
  await expect(detail.getByText(mine.message)).toBeVisible();
  await page.goBack();
  await expect(detail).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Assigned to', exact: true })).toHaveValue('mine');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: new RegExp(mine.message) }).click();
  await expect(detail.getByText(mine.message)).toBeVisible();
  await expect(detail).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await detail.getByRole('button', { name: 'Back to inbox' }).click();
  await expect(page.getByRole('button', { name: new RegExp(mine.message) })).toBeFocused();
});

test('overview task shortcuts open the assigned queues and browser history restores them', async ({ page }) => {
  await firebase(page);
  await api(page, (url) => {
    if (url.pathname === '/v1/me') return { json: { id: reviewerId,
      permissions: ['admin:read', 'question.read', 'question.review', 'report.read'] } };
    if (url.pathname === '/v1/admin/catalog') return { json: [] };
    if (url.pathname === '/v1/admin/dashboard') return { json: { published: 12, drafts: 3, awaitingReview: 2,
      recent: [], openReports: 3, assigned: { explanations: 1, reports: 2 } } };
    if (['/v1/admin/reports', '/v1/admin/explanation-assignments'].includes(url.pathname)) return { json: { items: [], next: null } };
    return { status: 404, json: {} };
  });
  await login(page, 5173);
  await page.getByRole('button', { name: 'English', exact: true }).click();
  const tasks = page.getByRole('region', { name: 'Work queues', exact: true });
  const reports = page.waitForRequest(request => request.url().endsWith('/v1/admin/reports?status=OPEN&mine=true'));
  await tasks.getByRole('button', { name: /User Reports/ }).click();
  await reports;
  await expect(page).toHaveURL(/desk=support&view=reports&mine=true&status=OPEN/);
  await page.goBack();
  const explanations = page.waitForRequest(request => request.url().endsWith('/v1/admin/explanation-assignments?mine=true'));
  await tasks.getByRole('button', { name: /Explanations/ }).click();
  await explanations;
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Assigned to' })).toHaveValue('true');
});

test('payment portal requires sign-in, keeps a failed evidence upload retryable, and renders history in Myanmar', async ({ page }) => {
  let payment = { ...submission };
  let draftAttempts = 0;
  let draftKey;
  let attempts = 0;
  let key;
  await page.setViewportSize({ width: 390, height: 844 });
  await firebase(page);
  await api(page, (url, request) => {
    if (url.pathname === '/v1/products') return { json: [product] };
    if (url.pathname === '/v1/payments/submissions') {
      const body = request.postDataJSON();
      expect(body).toMatchObject({ productId, version: 1 });
      if (++draftAttempts === 1) {
        draftKey = body.requestId;
        return { status: 503, json: {} };
      }
      expect(body.requestId).toBe(draftKey);
      return { status: 201, json: payment };
    }
    if (url.pathname.endsWith('/evidence')) {
      const payload = request.postData();
      const parsed = JSON.parse(payload.match(/\{"requestId"[^\r\n]+/)[0]);
      expect(parsed.amountClaimedMmk).toBe(3000);
      expect(parsed.paymentDate).toBe('2025-08-15T03:00:00.000Z');
      expect(payload).toContain('filename="receipt.png"');
      if (++attempts === 1) { key = parsed.requestId; return { status: 503, json: {} }; }
      expect(parsed.requestId).toBe(key);
      payment = { ...payment, status: 'SUBMITTED', evidence: [{ id: evidenceId, createdAt }] };
      return { status: 201, json: payment };
    }
    if (url.pathname === '/v1/payments/my-submissions') return { json: { items: [payment], next: null } };
    if (url.pathname.endsWith(id)) return { json: payment };
    return { status: 404, json: {} };
  });
  await page.goto('http://127.0.0.1:5174');
  await expect(page.getByRole('button', { name: 'အကောင့်ဝင်ရန်', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ရွေးချယ်ရန်' })).toHaveCount(0);
  await login(page, 5174);
  await page.getByRole('button', { name: 'ရွေးချယ်ရန်', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'ရွေးချယ်ရန်', exact: true }).click();
  await expect(page.getByText('စမ်းသပ် လက်ခံသူ', { exact: false })).toBeVisible();
  await expect(page.getByText('ဖန်သားပြင်ပုံ တင်ပေးရုံဖြင့်', { exact: false })).toBeVisible();
  await page.locator('[name=paidAt]').fill('2025-08-15T09:30');
  await page.locator('[name=screenshot]').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: png });
  const submit = page.getByRole('button', { name: 'ငွေလွှဲမှတ်တမ်း တင်ရန်' });
  await submit.click();
  expect(attempts).toBe(0);
  await page.locator('[name=confirmed]').check();
  await submit.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await submit.click();
  await expect(page.getByText('စစ်ဆေးရန် တင်ပြီး', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'ပိတ်ရန်', exact: true }).click();
  await expect(page.locator('.history-row')).toContainText('သင်္ချာ Premium');
  await page.locator('.history-row').click();
  await expect(page.getByRole('heading', { name: 'သင်္ချာ Premium' })).toBeVisible();
  expect(draftAttempts).toBe(2);
  expect(attempts).toBe(2);
  expect(await page.locator('html').getAttribute('lang')).toBe('my');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

const basePermissions = ['admin:read', 'payment.read', 'payment.review', 'payment.approve', 'payment.reject', 'payment.assign', 'payment.audit.read'];
async function admin(page, permissions, decision, source = 'SCREENSHOT', own = false) {
  let row = { ...submission, source, status: 'UNDER_REVIEW', assignedReviewerId: reviewerId,
    amountClaimedMmk: source === 'SCREENSHOT' ? 3000 : null,
    claimedReference: source === 'ANDROID_REFERENCE' ? 'TEST1234' : submission.claimedReference,
    evidence: source === 'SCREENSHOT' ? [{ id: evidenceId, createdAt }] : [],
    ...(own && { userId: reviewerId, status: 'SUBMITTED', assignedReviewerId: null }) };
  let action;
  await firebase(page);
  await api(page, (url, request) => {
    const path = url.pathname;
    if (path === '/v1/me') return { json: { id: reviewerId, permissions } };
    if (path === '/v1/admin/catalog') return { json: [] };
    if (path === '/v1/admin/dashboard') return { json: { published: 0, drafts: 0, awaitingReview: 0, recent: [],
      openReports: null, assigned: { explanations: 0, reports: 0 } } };
    if (path === '/v1/admin/payments') {
      const filter = url.searchParams.get('status');
      const method = url.searchParams.get('source');
      return { json: { items: (!filter || filter === row.status) && (!method || method === source) ? [row] : [],
        next: null, counts: { [row.status]: 1 } } };
    }
    if (path.endsWith('/evidence/' + evidenceId)) return { contentType: 'image/png', body: png };
    if (path.endsWith('/review-history')) return { json: { next: null, items: action ? [
      { id: evidenceId, actorId: reviewerId, decision: action, newStatus: row.status, createdAt, notes: 'Verified fixture' },
    ] : [] } };
    if (source === 'ANDROID_REFERENCE' && path.endsWith('/hold')) {
      const body = request.postDataJSON();
      expect(body.feedback).toBe('Check your KPay history.');
      action = 'hold';
      row = { ...row, status: 'ON_HOLD', customerFeedback: body.feedback };
      return { status: 201, json: { id, status: row.status } };
    }
    if (path.endsWith('/' + decision)) {
      action = decision;
      const body = request.postDataJSON();
      if (decision === 'approve') {
        expect(body.verifiedAmountMmk).toBe(3000);
        expect(Object.values(body.checklist)).toEqual([true, true, true, true, true]);
        expect(body.verifiedReference).toBe('TEST1234');
        expect(body.referenceUnavailableReviewed).toBeUndefined();
      } else expect(body.feedback).toBe('No matching transfer.');
      row = decision === 'approve' ? { ...row, status: 'APPROVED', verifiedReference: body.verifiedReference,
        activeEntitlements: [{ name: row.productSnapshot.name, expiresAt: null }] } : { ...row, status: 'REJECTED' };
      return { status: 201, json: { id, status: row.status } };
    }
    if (path.endsWith(id)) return { json: row };
    return { status: 404, json: {} };
  });
  await login(page, 5173);
  return () => action;
}

test('admin filters the queue, previews assigned evidence, and only approves after completing the checklist', async ({ page }) => {
  const action = await admin(page, basePermissions, 'approve');
  await page.getByRole('link', { name: 'ငွေပေးချေမှု', exact: true }).click();
  await page.locator('select[name=status]').selectOption('REJECTED');
  await page.getByRole('button', { name: 'ရှာရန်', exact: true }).click();
  await expect(page.getByText('မှတ်တမ်း မတွေ့ပါ။')).toBeVisible();
  await page.locator('select[name=status]').selectOption('UNDER_REVIEW');
  await page.getByRole('button', { name: 'ရှာရန်', exact: true }).click();
  await page.locator('.question-row').click();
  await page.getByRole('button', { name: 'ဖန်သားပြင်ပုံ', exact: false }).click();
  await expect(page.getByRole('img', { name: 'ငွေလွှဲ ဖန်သားပြင်ပုံ' })).toBeVisible();
  await page.getByRole('button', { name: 'အတည်ပြုရန်', exact: true }).click();
  await page.locator('form:has([name=receivedAt]) [name=amount]').fill('3000');
  await page.locator('[name=receivedAt]').fill('2025-08-15T09:30:05');
  await page.locator('form:has([name=receivedAt]) [name=reference]').fill('TEST1234');
  await page.locator('[name=notes]').fill('Verified fixture');
  await page.getByRole('button', { name: 'English', exact: true }).click();
  const amount = page.getByText('Expected amount', { exact: true }).locator('..');
  await expect(amount.getByText('3,000 MMK', { exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'I verified the exact amount, reference, transfer time, and non-duplication in the official receiving history.' })).toBeVisible();
  await expect(page.locator('[name=notes]')).toHaveValue('Verified fixture');
  await page.getByRole('button', { name: 'မြန်မာ', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'လက်ခံသူ၏ တရားဝင် မှတ်တမ်းတွင် ငွေပမာဏ၊ ငွေလွှဲအမှတ်၊ အချိန်နှင့် ထပ်တူမရှိကြောင်း စစ်ဆေးအတည်ပြုပြီးပါပြီ။' })).toBeVisible();
  const approve = page.getByRole('button', { name: 'ငွေလက်ခံမှု အတည်ပြုပြီး အသုံးပြုခွင့်ပေးရန်' });
  await approve.click();
  expect(action()).toBeUndefined();
  for (const field of await page.locator('input[type=checkbox][required]').all()) await field.check();
  page.once('dialog', (dialog) => dialog.accept());
  await approve.click();
  await page.getByText('စစ်ဆေးမှု မှတ်တမ်း', { exact: true }).click();
  await expect(page.getByText('Verified fixture', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'အတည်ပြုရန်', exact: true })).toHaveCount(0);
  expect(action()).toBe('approve');
});

test('staff without payment permissions see no payment entry, and authorized reviewers can reject', async ({ browser, page }) => {
  await admin(page, ['admin:read', 'question.read'], 'reject');
  await expect(page.getByRole('heading', { name: 'လုပ်ငန်း အနှစ်ချုပ်', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ငွေပေးချေမှု', exact: true })).toHaveCount(0);
  const reviewer = await browser.newPage();
  const action = await admin(reviewer, basePermissions, 'reject');
  await reviewer.getByRole('link', { name: 'ငွေပေးချေမှု', exact: true }).click();
  await reviewer.locator('.question-row').click();
  await reviewer.getByRole('button', { name: 'ပယ်ချရန်', exact: true }).click();
  await reviewer.locator('[name=feedback]').fill('No matching transfer.');
  await reviewer.getByRole('button', { name: 'စစ်ဆေးမှုရလဒ် သိမ်းရန်', exact: true }).click();
  await expect(reviewer.getByRole('heading', { name: 'သင်္ချာ Premium · ပယ်ချပြီး' })).toBeVisible();
  expect(action()).toBe('reject');
  await reviewer.close();
});

test('admin holds an unmatched Android KPay reference and later verifies it to grant Premium', async ({ page }) => {
  const action = await admin(page, basePermissions, 'approve', 'ANDROID_REFERENCE');
  await page.getByRole('link', { name: 'ငွေပေးချေမှု', exact: true }).click();
  await page.locator('select[name=source]').selectOption('ANDROID_REFERENCE');
  await page.getByRole('button', { name: 'ရှာရန်', exact: true }).click();
  const row = page.getByRole('button', { name: /Android .*TEST1234/ });
  await expect(row.getByText('TEST1234', { exact: true })).toBeVisible();
  await row.click();
  await expect(page.getByRole('button', { name: 'အချက်အလက် တောင်းရန်', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'ငွေပေးချေမှု ဆိုင်းငံ့ရန်', exact: true }).click();
  await page.locator('[name=feedback]').fill('Check your KPay history.');
  await page.getByRole('button', { name: 'စစ်ဆေးမှုရလဒ် သိမ်းရန်', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'သင်္ချာ Premium · ငွေမရရှိသေး၍ ဆိုင်းငံ့ထားသည်' })).toBeVisible();
  expect(action()).toBe('hold');
  await page.getByRole('button', { name: 'အတည်ပြုရန်', exact: true }).click();
  await expect(page.locator('[name=noReference]')).toHaveCount(0);
  await page.locator('form:has([name=receivedAt]) [name=amount]').fill('3000');
  await page.locator('[name=receivedAt]').fill('2025-08-15T09:30:05');
  const reference = page.locator('form:has([name=receivedAt]) [name=reference]');
  await expect(reference).toHaveAttribute('required', '');
  await reference.fill('TEST1234');
  await page.locator('[name=notes]').fill('Verified fixture');
  for (const field of await page.locator('input[type=checkbox][required]').all()) await field.check();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'ငွေလွှဲမှု အတည်ပြုပြီး ပရီမီယံ အသုံးပြုခွင့်ပေးရန်' }).click();
  await expect(page.getByRole('heading', { name: 'သင်္ချာ Premium · အတည်ပြုပြီး' })).toBeVisible();
  await expect(page.locator('dd').filter({ hasText: 'သင်္ချာ Premium' })).toBeVisible();
  expect(action()).toBe('approve');
});

test('payment details explain why a reviewer cannot claim their own submission', async ({ page }) => {
  await admin(page, basePermissions, 'approve', 'ANDROID_REFERENCE', true);
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('link', { name: 'Payments', exact: true }).click();
  await page.locator('.payment-queue-row').click();
  await expect(page.getByText('This is your own submission.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Take ownership' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  await expect(page.getByText('Expected amount', { exact: true })).toBeVisible();
  await expect(page.getByText('Submission details', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('This is your own submission.', { exact: false })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Back to payments', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Payment queue', exact: true })).toBeVisible();
});

test('admin mobile navigation closes on selection and the overview opens the review queue', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await firebase(page);
  await api(page, (url) => {
    if (url.pathname === '/v1/me') return { json: { id: reviewerId, permissions: ['admin:read', 'question.read'] } };
    if (url.pathname === '/v1/admin/catalog') return { json: [] };
    if (url.pathname === '/v1/admin/dashboard') return { json: { published: 12, drafts: 3, awaitingReview: 2,
      recent: [], openReports: null, assigned: { explanations: 0, reports: 0 } } };
    if (url.pathname === '/v1/admin/questions') return { json: { items: [], next: null } };
    return { status: 404, json: {} };
  });
  await login(page, 5173);
  const menu = page.getByRole('button', { name: 'စီမံခန့်ခွဲရေး မီနူး' });
  const navigation = page.getByRole('navigation', { name: 'စီမံခန့်ခွဲရေး မီနူး', includeHidden: true });
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(navigation).toBeHidden();
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await navigation.getByRole('link', { name: 'မေးခွန်းများ' }).click();
  await expect(page.getByRole('heading', { name: 'မေးခွန်းများ', level: 1 })).toBeFocused();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await menu.click();
  await navigation.getByRole('link', { name: 'လုပ်ငန်း အနှစ်ချုပ်' }).click();
  const reviewRequest = page.waitForRequest((request) => new URL(request.url()).searchParams.get('status') === 'IN_REVIEW');
  await page.getByRole('button', { name: /စစ်ဆေးရန် မေးခွန်းများ/ }).click();
  await reviewRequest;
  await expect(page.getByRole('combobox', { name: 'အခြေအနေအလိုက် မေးခွန်းများ' })).toHaveValue('IN_REVIEW');
  await expect(page.getByRole('heading', { name: 'မေးခွန်းများ', level: 1 })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('slow Admin entry shows useful tips and clears on success or error', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('admin_portal_language', 'en'));
  await firebase(page);
  let releaseDashboard;
  let releaseAccount;
  const account = new Promise(resolve => { releaseAccount = resolve; });
  const dashboard = new Promise(resolve => { releaseDashboard = resolve; });
  let fail = false;
  await api(page, async url => {
    if (url.pathname === '/v1/me') {
      await account;
      return { json: { id: reviewerId, permissions: ['admin:read', 'question.read'] } };
    }
    if (url.pathname === '/v1/admin/dashboard') {
      await dashboard;
      if (fail) return { status: 503, json: { message: 'Service unavailable' } };
      return { json: { published: 0, drafts: 0, awaitingReview: 0, recent: [],
        openReports: null, assigned: { explanations: 0, reports: 0 } } };
    }
    return { status: 404, json: {} };
  });
  try {
    await login(page, 5173, 'Sign In');
    await expect(page.getByText('Connecting to Reed Admin…', { exact: true })).toBeVisible();
    await expect(page.getByText('While you wait', { exact: true })).toBeVisible();
    const tip = page.getByText(/Open the review or publishing queue directly/);
    await expect(tip).toBeVisible();
    await page.getByRole('button', { name: 'Pause tips' }).click();
    await expect(page.getByRole('button', { name: 'Resume tips' })).toBeVisible();
    releaseAccount();
    await expect(page.getByText('Loading your dashboard…', { exact: true })).toBeVisible();
    await expect(tip).toBeVisible();
    releaseDashboard();
    await expect(page.getByRole('region', { name: 'Work queues' })).toBeVisible();
    await expect(page.getByText('While you wait', { exact: true })).toHaveCount(0);

    fail = true;
    await page.reload();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByText('Loading your dashboard…', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeEnabled();
    fail = false;
    await page.getByRole('button', { name: 'Retry', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Work queues' })).toBeVisible();
  } finally {
    releaseAccount();
    releaseDashboard();
  }
});

test('admin follows the app theme and keeps mobile dropdowns usable while the catalog loads', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => localStorage.setItem('admin_portal_language', 'en'));
  await firebase(page);
  const subject = 'Grade 12 · ' + 'A long subject name '.repeat(5);
  let catalogCalls = 0;
  let dashboardCalls = 0;
  let releaseCatalog;
  const catalogReady = new Promise(resolve => { releaseCatalog = resolve; });
  await api(page, async url => {
    const path = url.pathname;
    if (path === '/v1/me') return { json: { id: reviewerId, permissions: ['admin:read', 'question.read', 'question.create'] } };
    if (path === '/v1/admin/dashboard') {
      dashboardCalls++;
      return { json: { published: 0, drafts: 0, awaitingReview: 0, recent: [],
        openReports: null, assigned: { explanations: 0, reports: 0 } } };
    }
    if (path === '/v1/admin/catalog') {
      catalogCalls++;
      await catalogReady;
      return { json: [{ id: evidenceId, name: subject, topics: [{ id: productId, name: 'A long topic name '.repeat(5) }] }] };
    }
    if (path === '/v1/admin/questions') return { json: { items: [], next: null } };
    return { status: 404, json: {} };
  });

  try {
    await login(page, 5173, 'Sign In');
    await expect(page.getByRole('region', { name: 'Work queues' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(catalogCalls).toBe(0);
    expect(dashboardCalls).toBe(1);

    await page.getByRole('button', { name: 'Main Navigation' }).click();
    await page.getByRole('link', { name: 'Questions', exact: true }).click();
    const queues = page.getByRole('combobox', { name: 'Question queues' });
    await expect(queues).toBeEnabled();
    expect(await queues.evaluate(el => getComputedStyle(el).appearance)).toBe('auto');
    await queues.press('End');
    await expect(queues).toHaveValue('ARCHIVED');
    await expect(page).toHaveURL(/status=ARCHIVED/);
    const create = page.getByRole('button', { name: 'New Question', exact: true });
    await expect(create).toBeDisabled();
    releaseCatalog();
    await expect(create).toBeEnabled();
    expect(catalogCalls).toBe(1);
    expect(dashboardCalls).toBe(1);
    await page.getByText('More filters', { exact: true }).click();
    await page.getByRole('combobox', { name: 'Subject', exact: true }).selectOption(evidenceId);
    await page.getByRole('combobox', { name: 'Topic', exact: true }).selectOption(productId);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

    await page.getByRole('button', { name: 'Use light theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('combobox', { name: 'Topic', exact: true })).toHaveValue(productId);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('combobox', { name: 'Question queues' })).toHaveValue('ARCHIVED');
  } finally {
    releaseCatalog();
  }
});



test('draft queue identifies submission blockers and selects only ready drafts', async ({ page }) => {
  const items = [
    { questionId: id, prompt: 'Ready example', submissionBlocker: null },
    { questionId: evidenceId, prompt: 'Missing explanation example', submissionBlocker: 'needs_explanation' },
    { questionId: productId, prompt: 'Assigned example', submissionBlocker: 'assigned' },
  ].map(item => ({ ...item, status: 'DRAFT', version: 7, number: 1, type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    topicId: productId, creatorId: reviewerId }));
  await page.addInitScript(() => localStorage.setItem('admin_portal_language', 'en'));
  await firebase(page);
  let batch;
  await api(page, (url, request) => {
    if (url.pathname === '/v1/me') return { json: { id: reviewerId, permissions: ['admin:read', 'question.read', 'question.edit_own'] } };
    if (url.pathname === '/v1/admin/catalog') return { json: [] };
    if (url.pathname === '/v1/admin/dashboard') return { json: { published: 0, drafts: 3, awaitingReview: 0, recent: [],
      openReports: null, assigned: { explanations: 0, reports: 0 } } };
    if (url.pathname === '/v1/admin/questions') {
      const readiness = url.searchParams.get('readiness');
      const matches = readiness === 'ready' ? items.filter(item => !item.submissionBlocker) : items;
      return { json: { items: batch ? matches.filter(item => item.questionId !== id) : matches, next: null } };
    }
    if (url.pathname.endsWith('/batch-submit')) { batch = request.postDataJSON(); return { status: 201, json: { submitted: 1 } }; }
    return { status: 404, json: {} };
  });
  await login(page, 5173, 'Sign In');
  await page.getByRole('navigation').getByRole('link', { name: 'Questions', exact: true }).click();
  await page.getByRole('button', { name: 'Draft', exact: true }).click();
  await expect(page.locator('.draft-blocker').getByText('Needs explanation', { exact: true })).toBeVisible();
  await expect(page.locator('.draft-blocker').getByText('Assigned to a writer', { exact: true })).toBeVisible();
  await expect(page.locator('.question-list input[type=checkbox]')).toHaveCount(1);
  await page.getByLabel('Draft readiness').selectOption('ready');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(page.getByText('Missing explanation example')).toHaveCount(0);
  await page.getByRole('button', { name: 'Select 1' }).click();
  await expect(page.getByText('1 of 200 selected')).toBeVisible();
  await page.getByRole('button', { name: 'Submit for Review', exact: true }).click();
  await expect(page.getByText('1 sent for review')).toBeVisible();
  expect(batch).toEqual({ items: [{ questionId: id, version: 7 }] });
});

test('reviewers can bulk allow and publish with a refresh after a stale revision', async ({ page }) => {
  const rows = [
    { questionId: id, prompt: 'First review question', reviewAction: 'approve' },
    { questionId: evidenceId, prompt: 'Second review question', reviewAction: 'approve' },
    { questionId: productId, prompt: 'Reviewer’s own question', reviewAction: null },
  ].map(item => ({ ...item, version: 1, status: 'IN_REVIEW', type: 'SINGLE_CHOICE', topicId: productId }));
  const requests = [];
  await page.addInitScript(() => localStorage.setItem('admin_portal_language', 'en'));
  await firebase(page);
  await api(page, (url, request) => {
    if (url.pathname === '/v1/me') return { json: { id: reviewerId,
      permissions: ['admin:read', 'question.read', 'question.review', 'question.publish'] } };
    if (url.pathname === '/v1/admin/catalog') return { json: [{ id: evidenceId, name: 'Grade 10', topics: [{ id: productId, name: 'Math' }] }] };
    if (url.pathname === '/v1/admin/dashboard') return { json: {
      published: rows.filter(row => row.status === 'PUBLISHED').length, drafts: 0,
      awaitingReview: rows.filter(row => row.status === 'IN_REVIEW').length,
      approved: rows.filter(row => row.status === 'APPROVED').length,
      recent: [], openReports: null, assigned: { explanations: 0, reports: 0 },
    } };
    if (url.pathname === '/v1/admin/questions') return { json: {
      items: rows.filter(row => row.status === url.searchParams.get('status')), next: null,
    } };
    const action = url.pathname.split('/').at(-1);
    if (action !== 'batch-approve' && action !== 'batch-publish') return { status: 404, json: {} };
    const { items } = request.postDataJSON();
    requests.push({ action, items });
    const picked = rows.filter(row => items.some(item => row.questionId === item.questionId && row.version === item.version));
    if (picked.length !== items.length) return { status: 409, json: { message: 'This question changed.' } };
    for (const row of picked) {
      row.version++;
      row.status = action === 'batch-approve' ? 'APPROVED' : 'PUBLISHED';
      row.reviewAction = action === 'batch-approve' ? 'publish' : null;
    }
    return { status: 201, json: action === 'batch-approve' ? { approved: picked.length } : { published: picked.length } };
  });

  await login(page, 5173, 'Sign In');
  await page.getByRole('button', { name: /Awaiting review/ }).click();
  await expect(page.getByRole('checkbox', { name: /Reviewer’s own question/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Select 2', exact: true }).click();
  await expect(page.getByText('2 of 200 selected')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve and publish selected' })).toBeEnabled();
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Allow selected' }).click();
  expect(requests).toHaveLength(0);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Allow selected' }).click();
  await expect(page.getByRole('status').getByText('2 approved')).toBeVisible();
  expect(requests[0]).toEqual({ action: 'batch-approve', items: [id, evidenceId].map(questionId => ({ questionId, version: 1 })) });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('combobox', { name: 'Question queues' }).selectOption('APPROVED');
  await page.getByRole('button', { name: 'Select 2', exact: true }).click();
  rows[1].version++;
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Publish selected' }).click();
  await expect(page.getByRole('button', { name: 'Publish selected' })).toBeDisabled();
  await page.getByRole('button', { name: 'Refresh questions' }).click();
  await page.getByRole('button', { name: 'Select 2', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Publish selected' }).click();
  await expect(page.getByRole('status').getByText('2 published')).toBeVisible();
  expect(requests[2]).toEqual({ action: 'batch-publish', items: [{ questionId: id, version: 2 }, { questionId: evidenceId, version: 3 }] });
  await expect(page).toHaveURL(/status=APPROVED/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('a Superadmin can approve and publish a submitted question from its editor or the review queue', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('admin_portal_language', 'en'));
  const rows = [id, evidenceId].map((questionId, index) => ({
    id: questionId, questionId, topicId: productId, number: 1, version: 2, status: 'IN_REVIEW',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM', prompt: 'Superadmin question ' + (index + 1), explanation: 'The first answer is correct.',
    tags: [], references: [], updatedAt: createdAt, reviewAction: 'approve', creatorId: reviewerId,
    authorId: reviewerId, editorId: reviewerId, explanationAuthorId: reviewerId,
    question: { creatorId: reviewerId, topicId: productId, rankedOnly: true, publishedRevisionId: null, assignments: [] },
    options: [{ text: 'First', isCorrect: true }, { text: 'Second', isCorrect: false }],
  }));
  const calls = [];
  const base = '/v1/admin/questions';
  function publish(row) {
    row.status = 'PUBLISHED';
    row.version += 2;
    row.reviewAction = null;
    row.question.publishedRevisionId = row.id;
  }
  await firebase(page);
  await api(page, (url, request) => {
    const path = url.pathname;
    if (path === '/v1/me') return { json: { id: reviewerId, superadmin: true,
      permissions: ['admin:read', 'question.read', 'question.review', 'question.publish'] } };
    if (path === '/v1/admin/catalog') return { json: [{ id: evidenceId, name: 'Chemistry', topics: [{ id: productId, name: 'Atoms' }] }] };
    if (path === '/v1/admin/dashboard') return { json: { published: rows.filter(row => row.status === 'PUBLISHED').length,
      awaitingReview: rows.filter(row => row.status === 'IN_REVIEW').length, drafts: 0, approved: 0, recent: [],
      assigned: { explanations: 0, reports: 0 }, openReports: null } };
    if (path === base) return { json: { items: rows.filter(row => row.status === url.searchParams.get('status')), next: null } };
    if (path === base + '/' + id) return { json: rows[0] };
    if (path === base + '/' + id + '/approve-publish') {
      calls.push(request.postDataJSON());
      publish(rows[0]);
      return { status: 201, json: rows[0] };
    }
    if (path === base + '/batch-approve-publish') {
      calls.push(request.postDataJSON());
      publish(rows[1]);
      return { status: 201, json: { published: 1 } };
    }
    return { json: [] };
  });

  await login(page, 5173, 'Sign In');
  await page.getByRole('button', { name: /Awaiting review/ }).click();
  await page.getByRole('button', { name: /Superadmin question 1/ }).click();
  const editor = page.locator('section[aria-labelledby="editor-title"]');
  await expect(editor.getByText('Another reviewer must approve this question.')).toHaveCount(0);
  page.once('dialog', dialog => dialog.accept());
  await editor.getByRole('button', { name: 'Approve and publish', exact: true }).click();
  await expect(editor.getByText('Published', { exact: true })).toBeVisible();
  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('checkbox', { name: /Superadmin question 2/ }).check();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Approve and publish selected' }).click();
  await expect(page.getByRole('status').getByText('1 published')).toBeVisible();
  expect(calls).toEqual([{ version: 2 }, { items: [{ questionId: evidenceId, version: 2 }] }]);
});

test('save and submit sends canonical true/false labels and retains a draft if submission fails', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('admin_portal_language', 'en'));
  await firebase(page);
  const submissions = [];
  let saved;
  let status = 'DRAFT';
  const questionPath = '/v1/admin/questions/' + id;
  await api(page, (url, request) => {
    if (url.pathname === '/v1/me') return { json: { id: reviewerId,
      permissions: ['admin:read', 'question.read', 'question.create', 'question.edit_own', 'question.review'] } };
    if (url.pathname === '/v1/admin/catalog') return { json: [{ id: evidenceId, name: 'Grade 10', topics: [{ id: productId, name: 'Mathematics' }] }] };
    if (url.pathname === '/v1/admin/dashboard') return { json: { published: 0, drafts: 0, awaitingReview: 0, recent: [],
      openReports: null, assigned: { explanations: 0, reports: 0 } } };
    if (url.pathname === '/v1/admin/questions' && request.method() === 'GET') return { json: { items: [], next: null } };
    if (url.pathname === '/v1/admin/questions' && request.method() === 'POST') {
      const input = request.postDataJSON();
      saved = { ...input, id: evidenceId, questionId: id, number: 1, version: 4, status,
        question: { topicId: productId, creatorId: reviewerId, publishedRevisionId: null, assignments: [] },
        authorId: reviewerId, editorId: reviewerId, explanationAuthorId: reviewerId, image: null, explanationImage: null };
      return { status: 201, json: saved };
    }
    if (url.pathname === questionPath + '/submit-review') {
      submissions.push(request.postDataJSON());
      if (submissions.length === 1) return { status: 409, json: {} };
      status = 'IN_REVIEW';
      return { status: 201, json: { ...saved, status, version: 5 } };
    }
    return { status: 404, json: {} };
  });
  await login(page, 5173, 'Sign In');
  await page.getByRole('link', { name: 'Questions', exact: true }).click();
  await page.getByRole('button', { name: 'New Question', exact: true }).click();
  await page.locator('.editor').getByLabel('Question Type').selectOption('TRUE_FALSE');
  await expect(page.locator('.editor').getByLabel('Difficulty')).toHaveValue('MEDIUM');
  await page.getByRole('textbox', { name: 'Question Prompt' }).fill('Two is an even number.');
  await page.locator('#editor-explanation').fill('Two is divisible by two.');
  await page.getByRole('button', { name: 'Save & submit for review' }).click();
  await expect(page.getByText(/The draft was saved\. Submission for review failed\./)).toBeVisible();
  expect(saved.difficulty).toBe('MEDIUM');
  expect(saved.options).toEqual([{ text: 'မှန်', isCorrect: true }, { text: 'မှား', isCorrect: false }]);
  await page.getByRole('button', { name: 'Submit for Review', exact: true }).click();
  await expect(page.locator('.status.IN_REVIEW')).toHaveText('In Review');
  await expect(page.getByText('Another reviewer must approve this question.')).toBeVisible();
  expect(submissions).toEqual([{ version: 4 }, { version: 4 }]);
});

test('review opens on the answer preview and returned feedback is visible in the editor', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('admin_portal_language', 'en'));
  await firebase(page);
  const note = 'Explain why the other choices are incorrect.';
  let decision;
  let revision = {
    id: evidenceId, questionId: id, number: 1, version: 7, status: 'IN_REVIEW', topicId: productId,
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM', prompt: 'Which number is even?', explanation: 'Two is divisible by two.',
    options: [{ text: 'Two', isCorrect: true }, { text: 'Three', isCorrect: false }], tags: [], references: [],
    question: { topicId: productId, creatorId: evidenceId, publishedRevisionId: null, assignments: [] },
    authorId: evidenceId, editorId: evidenceId, explanationAuthorId: evidenceId, image: null, explanationImage: null,
  };
  const questionPath = '/v1/admin/questions/' + id;
  await api(page, (url, request) => {
    if (url.pathname === '/v1/me') return { json: { id: reviewerId,
      permissions: ['admin:read', 'question.read', 'question.review', 'question.edit_any'] } };
    if (url.pathname === '/v1/admin/catalog') return { json: [{ id: evidenceId, name: 'Grade 10', topics: [{ id: productId, name: 'Mathematics' }] }] };
    if (url.pathname === '/v1/admin/dashboard') return { json: { published: 0, drafts: 0, awaitingReview: 1, recent: [],
      openReports: null, assigned: { explanations: 0, reports: 0 } } };
    if (url.pathname === '/v1/admin/questions') return { json: { items: [{ ...revision, creatorId: evidenceId }], next: null } };
    if (url.pathname === questionPath) return { json: revision };
    if (url.pathname === questionPath + '/request-changes') {
      decision = request.postDataJSON();
      revision = { ...revision, status: 'CHANGES_REQUESTED', version: 8,
        decisions: [{ action: 'CHANGES_REQUESTED', note: decision.note }] };
      return { status: 201, json: revision };
    }
    return { status: 404, json: {} };
  });
  await login(page, 5173, 'Sign In');
  await page.getByRole('button', { name: /Awaiting review/ }).click();
  await page.getByRole('button', { name: /Which number is even/ }).click();
  await expect(page).toHaveURL(/status=IN_REVIEW.*record=/);
  await page.reload();
  const editor = page.locator('.editor');
  await expect(page.locator('.question-desk > .register')).toBeHidden();
  await expect(editor.locator('.status.IN_REVIEW')).toHaveText('In Review');
  await expect(editor.getByRole('region', { name: 'Preview', exact: true })
    .getByText('Two is divisible by two.', { exact: true })).toBeVisible();
  await expect(editor.getByRole('textbox', { name: 'Question Prompt' })).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(editor.getByRole('button', { name: 'Request Changes' })).toBeDisabled();
  await editor.getByRole('textbox', { name: 'Reviewer Feedback' }).fill(note);
  await editor.getByRole('button', { name: 'Request Changes' }).click();
  await expect(editor.getByText(note, { exact: true })).toBeVisible();
  expect(decision).toEqual({ version: 7, note });
  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('button', { name: /Which number is even/ })).toBeFocused();
  await page.getByRole('combobox', { name: 'Question queues' }).selectOption('CHANGES_REQUESTED');
  await page.getByRole('button', { name: /Which number is even/ }).click();
  await expect(editor.getByText(note, { exact: true })).toBeVisible();
});


test('daily ranked maker keeps the schedule while staff import ranked questions in a new tab', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('admin_portal_language', 'en'));
  const season = { id: reviewerId, name: 'Season fixture', startsAt: '2028-05-01T00:00:00Z', endsAt: '2028-06-01T00:00:00Z' };
  const subject = { id: productId, name: 'Chemistry', topics: [] };
  const chapter = { id: evidenceId, name: 'Atomic structure' };
  const file = 'quizzes/G11/G11_chem_Chapter_3_MCQ.json';
  const repository = 'https://github.com/arkotthelegend/reference';
  const mapping = { grade: '11', subject: 'Chemistry', chapter: '3', subsection: null };
  const destination = { subject, topic: chapter };
  const counts = { source: 2, eligible: 2, created: 0, alreadyPresent: 0, invalid: 0, conflict: 0, deferred: 0,
    missingExplanation: 0, fileErrors: 0 };
  const report = { repository, commit: 'a'.repeat(40), mapping, destination, counts, files: [], issues: [] };
  const question = { id: reviewerId, type: 'TRUE_FALSE', prompt: 'An approved ranked question' };
  let saved;
  subject.topics.push(chapter);
  let importedGitHub;
  await firebase(page.context());
  await api(page.context(), (url, request) => {
    const path = url.pathname;
    if (path === '/v1/me') return { json: { id: reviewerId, permissions: ['admin:read', 'competition.manage',
      'catalog:write', 'question.create', 'question.read'] } };
    if (path === '/v1/admin/catalog') return { json: [subject] };
    if (path === '/v1/admin/dashboard') return { json: { published: 0, drafts: 0, awaitingReview: 0, recent: [],
      assigned: { explanations: 0, reports: 0 }, openReports: null } };
    if (path.endsWith('/seasons')) return { json: [season] };
    if (path.endsWith('/candidates')) return { json: [question] };
    if (path.endsWith('/github/discover')) return { json: { repository, branch: 'main', commit: report.commit,
      discoveryId: id, files: [{ path: file, url: repository + '/blob/main/' + file, kind: 'mcq', mapping, inferredGrade: false }] } };
    if (path.endsWith('/github/preview')) {
      expect(request.postDataJSON()).toMatchObject({ rankedOnly: true, selectQuestions: true,
        destination: { subject: { id: subject.id }, topic: { id: chapter.id } } });
      return { json: { ...report, previewId: id, samples: [],
        questions: [{ path: file, number: 1, prompt: 'GitHub question one' }, { path: file, number: 2, prompt: 'GitHub question two' }] } };
    }
    if (path.endsWith('/github/confirm')) {
      importedGitHub = request.postDataJSON();
      return { json: { ...report, counts: { ...counts, created: 1 }, createdItems: [],
        createdAt, id, repeated: false } };
    }
    if (path === '/v1/admin/competitions' && request.method() === 'POST') {
      saved = request.postDataJSON();
      return { status: 201, json: { id } };
    }
    if (path === '/v1/admin/competitions/' + id) return { json: {
      ...saved, id, status: 'DRAFT', format: 'DAILY', startsAt: '2028-05-10T12:15:00Z', endsAt: '2028-05-10T17:30:00Z',
      durationSeconds: 900, questions: [{ revision: { ...question, topicId: chapter.id } }],
    } };
    return { json: [] };
  });

  await login(page, 5173, 'Sign In');
  await page.getByRole('button', { name: 'Daily Exam Automation' }).click();
  await page.getByRole('button', { name: 'Special Events & Seasons' }).click();
  await expect(page).toHaveURL(/desk=competitions&view=events/);
  await page.getByRole('combobox', { name: 'Competition template' }).selectOption('daily');
  await page.getByLabel('Title', { exact: true }).fill('Daily chemistry');
  await page.getByLabel('Myanmar date').fill('2028-05-10');
  await page.getByLabel('Opens at (Myanmar time)').fill('18:45');
  await page.getByLabel('Duration (minutes)').fill('15');
  await page.getByLabel('Maximum participants').fill('250');
  await page.getByRole('combobox', { name: 'Subject', exact: true }).selectOption(subject.id);
  await page.getByRole('combobox', { name: 'Season', exact: true }).selectOption(season.id);
  const popup = page.context().waitForEvent('page');
  await page.getByRole('link', { name: 'Import from GitHub repository' }).click();
  const importer = await popup;
  await expect(importer).toHaveURL(/import=github&ranked=true/);
  await importer.getByRole('button', { name: 'Find source files' }).click();
  await importer.getByRole('combobox', { name: 'Subject', exact: true }).selectOption('Chemistry');
  await importer.getByRole('combobox', { name: 'Chapter', exact: true }).selectOption('3');
  await importer.getByLabel('Destination subject').selectOption(subject.id);
  await importer.getByLabel('Destination topic').selectOption(chapter.id);
  await importer.getByRole('button', { name: 'Preview questions' }).click();
  await importer.getByRole('button', { name: 'Select up to 250' }).click();
  await expect(importer.getByRole('checkbox', { name: /GitHub question one/ })).toBeChecked();
  await expect(importer.getByRole('checkbox', { name: /GitHub question two/ })).toBeChecked();
  await importer.getByRole('button', { name: 'Clear selection' }).click();
  await importer.getByRole('checkbox', { name: /GitHub question two/ }).check();
  await importer.getByRole('button', { name: 'Import drafts' }).click();
  await expect(importer.getByRole('heading', { name: 'Import receipt' })).toBeVisible();
  expect(importedGitHub.selectedQuestions).toEqual([{ path: file, number: 2 }]);
  await importer.close();
  await expect(page.getByLabel('Opens at (Myanmar time)')).toHaveValue('18:45');
  await expect(page.getByRole('button', { name: 'Save draft' })).toBeDisabled();
  await page.getByRole('checkbox', { name: question.prompt }).check();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { name: 'Daily chemistry · Draft' })).toBeVisible();
  expect(saved).toMatchObject({ day: '2028-05-10', dailyStart: '18:45', durationMinutes: 15, capacity: 250, seasonId: season.id,
    subjectId: subject.id, revisionIds: [question.id] });
  expect(saved).not.toHaveProperty('window');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('ranked draft keeps earlier picks when staff add questions from another page', async ({ page }) => {
  const season = { id: reviewerId, name: 'Season fixture' };
  let saved;
  await firebase(page);
  await api(page, (url, request) => {
    const path = url.pathname;
    if (path === '/v1/me') return { json: { id: reviewerId, permissions: ['admin:read', 'competition.manage'] } };
    if (path === '/v1/admin/catalog') return { json: [{ id: productId, name: 'Math', topics: [] }] };
    if (path === '/v1/admin/dashboard') return { json: { published: 0, drafts: 0, awaitingReview: 0, recent: [],
      assigned: { explanations: 0, reports: 0 }, openReports: null } };
    if (path.endsWith('/seasons')) return { json: [season] };
    if (path === '/v1/admin/competitions' && request.method() === 'POST') {
      saved = request.postDataJSON();
      return { status: 201, json: { id } };
    }
    if (path === '/v1/admin/competitions/' + id) return { json: {
      ...saved, id, status: 'DRAFT', startsAt: '2028-05-10T11:30:00Z',
      entryEndsAt: '2028-05-10T12:00:00Z', endsAt: '2028-05-10T12:30:00Z',
      format: 'SCHEDULED_WINDOW', durationSeconds: 1200,
      questions: saved.revisionIds.map((revisionId) => ({ revision: { id: revisionId, prompt: 'Problem ' + revisionId } })),
    } };
    if (path.endsWith('/candidates')) {
      const offset = Number(url.searchParams.get('offset'));
      return { json: Array.from({ length: 50 }, (_, i) => ({ id: String(offset + i), prompt: 'Problem ' + (offset + i), type: 'TRUE_FALSE' })) };
    }
    return { json: [] };
  });
  await login(page, 5173);
  await page.getByRole('navigation').getByRole('link', { name: 'ပြိုင်ပွဲများ' }).click();
  await page.getByRole('button', { name: 'အထူးပြိုင်ပွဲနှင့် Elo ရာသီများ' }).click();
  await page.getByRole('combobox', { name: 'ဘာသာရပ်', exact: true }).selectOption(productId);
  await page.getByLabel('Problem 0', { exact: true }).check();
  await page.getByRole('button', { name: 'နောက်စာမျက်နှာ' }).click();
  await page.getByLabel('Problem 50', { exact: true }).waitFor();
  await page.getByRole('button', { name: /၂၀ ခု ထပ်ရွေးရန်|20 ခု ထပ်ရွေးရန်/ }).click();
  const sequence = page.locator('ol.answer-preview li');
  await expect(sequence).toHaveCount(21);
  await expect(sequence.first()).toContainText('Problem 0');
  await expect(sequence.nth(1)).toContainText('Problem 50');
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Special Events & Elo Seasons' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Question order preview · 21 selected' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Subject', exact: true })).toHaveValue(productId);
  await expect(sequence.first()).toContainText('Problem 0');
  await page.getByRole('button', { name: 'မြန်မာ', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'my');
  await expect(page.getByRole('heading', { name: 'အထူးပြိုင်ပွဲနှင့် Elo ရာသီ စီမံခန့်ခွဲမှု' })).toBeVisible();
  await expect(sequence).toHaveCount(21);
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('combobox', { name: 'Competition template' }).selectOption('window');
  await page.getByLabel('Title', { exact: true }).fill('Timed fixture');
  await page.getByLabel('Myanmar date').fill('2028-05-10');
  await page.getByRole('combobox', { name: 'Season', exact: true }).selectOption(season.id);
  await page.getByLabel('Opens at (Myanmar time)').fill('18:00');
  await page.getByLabel('Last entry at (Myanmar time, optional)').fill('18:30');
  await page.getByLabel('Closes at (Myanmar time)').fill('19:00');
  await page.getByLabel('Maximum participants').fill('500');
  await expect(page.getByRole('link', { name: 'Import from GitHub repository' })).toHaveAttribute(
    'href',
    '?desk=questions&import=github&ranked=true',
  );
  await expect(page.getByRole('link', { name: 'Write a ranked question' })).toHaveAttribute(
    'href', '?desk=questions&record=new&ranked=true',
  );
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { name: 'Timed fixture · Draft' })).toBeVisible();
  expect(saved).toMatchObject({
    day: '2028-05-10',
    capacity: 500,
    window: { opens: '18:00', entryCloses: '18:30', closes: '19:00' },
  });
  expect(saved.revisionIds).toHaveLength(21);
  await expect(page.getByLabel('Last entry at (Myanmar time, optional)')).toHaveValue('18:30');
  await expect(page.getByLabel('Closes at (Myanmar time)')).toHaveValue('19:00');
});

test('notes desk filters, edits with math preview, previews dialogues and cards, handles conflicts, and adapts to mobile', async ({ page }) => {
  const myId = 'a'.repeat(64);
  const myDraftId = 'b'.repeat(64);
  const phyId = 'c'.repeat(64);
  const enId = 'd'.repeat(64);
  const store = new Map([
    [myId, {
      id: myId, version: 1, title: 'သီကုံးပန်းသွင်နေ့တိုင်းဆင်', group: 'G10/poetry', status: 'PUBLISHED',
      working: {
        title: 'သီကုံးပန်းသွင်နေ့တိုင်းဆင်', group: 'G10/poetry', noteBlocks: [], pictures: [],
        items: [
          { q: 'ကရိုဏ်း', a: 'အက္ခရာအသံတို့၏ ဖြစ်ကြောင်း။' },
          { q: 'ကဝိလက္ခဏာ', a: 'ပညာရှိစာဆိုတို့၏ သဘောလက္ခဏာ။' },
        ],
      },
    }],
    [myDraftId, {
      id: myDraftId, version: 2, title: 'မြန်မာစကားပြေ မူကြမ်း', group: 'G11/prose', status: 'DRAFT',
      working: {
        title: 'မြန်မာစကားပြေ မူကြမ်း', group: 'G11/prose', noteBlocks: [{ type: 'paragraph', text: 'စကားပြေ မှတ်စု။' }], pictures: [],
        items: [{ q: 'ဝေါဟာရ', a: 'အဓိပ္ပာယ်ဖွင့်ဆိုချက်။' }],
      },
    }],
    [phyId, {
      id: phyId, version: 1, title: 'Chapter 1 Formulas', group: 'G10/phy/formulas', status: 'PUBLISHED',
      working: {
        title: 'Chapter 1 Formulas', group: 'G10/phy/formulas', noteBlocks: [], pictures: [],
        items: [
          { q: 'Expression for a physical quantity', a: '$Q = Nu$' },
          { q: 'Conversion for foot', a: '$1\\text{ ft} = 0.3048\\text{ m}$' },
        ],
      },
    }],
    [enId, {
      id: enId, version: 1, title: 'Unit 5 – Trains', group: 'G10/en/dialogues', status: 'PUBLISHED',
      working: {
        title: 'Unit 5 – Trains', group: 'G10/en/dialogues', pictures: [], items: [],
        noteBlocks: [
          { type: 'paragraph', text: 'A: Where did you go on your holiday?' },
          { type: 'paragraph', text: 'B: I went to Bagan with my parents.' },
        ],
      },
    }],
  ]);
  let failNextSaveWithConflict = false;

  await firebase(page);
  await api(page, (url, request) => {
    const path = url.pathname;
    if (path === '/v1/me') return { json: { id: reviewerId, permissions: ['admin:read', 'question.read', 'question.create', 'question.publish'] } };
    if (path === '/v1/admin/dashboard') return { json: { published: 0, drafts: 0, awaitingReview: 0, recent: [],
      assigned: { explanations: 0, reports: 0 }, openReports: null } };
    if (path === '/v1/admin/notes' && request.method() === 'GET') {
      return { json: Array.from(store.values(), ({ working: _w, ...summary }) => summary) };
    }
    if (path.startsWith('/v1/admin/notes/') && request.method() === 'GET') {
      const noteId = path.split('/').at(-1);
      const entry = store.get(noteId);
      return entry ? { json: entry } : { status: 404, json: {} };
    }
    if (path === '/v1/admin/notes' && request.method() === 'POST') {
      if (failNextSaveWithConflict) {
        failNextSaveWithConflict = false;
        return { status: 409, json: { message: 'Reload this note before saving.' } };
      }
      const body = request.postDataJSON();
      const idToSave = body.id ?? 'e'.repeat(64);
      const next = {
        id: idToSave,
        version: body.version + 1,
        title: body.note.title,
        group: body.note.group,
        status: body.status,
        working: body.note,
      };
      store.set(idToSave, next);
      return { json: next };
    }
    return { json: [] };
  });

  await page.setViewportSize({ width: 1280, height: 860 });
  await login(page, 5173);
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Notes', exact: true }).click();

  // Subject tabs show counts and Myanmar poetry topic loads automatically
  const myTab = page.getByRole('tab', { name: /Myanmar/ });
  await expect(myTab).toContainText('2');
  await expect(page.getByLabel('Topic title')).toHaveValue('သီကုံးပန်းသွင်နေ့တိုင်းဆင်');

  // Filter by status, section, grade, and search
  await page.getByRole('button', { name: /^Draft/ }).click();
  await expect(page.locator('.notes-index-row')).toHaveCount(1);
  await expect(page.locator('.notes-index-row')).toContainText('မြန်မာစကားပြေ မူကြမ်း');
  await page.getByRole('button', { name: /^All/ }).click();
  await page.getByLabel('Filter grade').selectOption('G10');
  await page.getByLabel('Filter section').selectOption('poetry');
  await expect(page.locator('.notes-index-row')).toHaveCount(1);
  await page.getByRole('button', { name: 'Use dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Use light theme' }).click();

  // Physics formulas: live KaTeX preview, card add/reorder, incomplete validation jump
  await page.getByRole('tab', { name: /Physics/ }).click();
  await expect(page.getByLabel('Topic title')).toHaveValue('Chapter 1 Formulas');
  await expect(page.locator('.notes-card-math-preview .katex').first()).toBeVisible();

  await page.locator('.notes-section-head').getByRole('button', { name: 'Add card' }).click();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('alert')).toContainText('Complete both sides of card 3.');
  await page.locator('.notes-card-item').nth(2).locator('textarea').first().fill('Speed');
  await page.locator('.notes-card-item').nth(2).locator('textarea').nth(1).fill('$v = s/t$');
  await page.getByRole('button', { name: 'Move card 3 up' }).click();
  await expect(page.locator('.notes-card-item').nth(1).locator('textarea').first()).toHaveValue('Speed');

  // Save draft, then verify Discard reverts unsaved edits
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Draft saved' })).toBeVisible();
  await page.getByLabel('Topic title').fill('Temp edit');
  await page.getByRole('button', { name: 'Discard' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Discard edits' }).click();
  await expect(page.getByLabel('Topic title')).toHaveValue('Chapter 1 Formulas');

  // Publish confirmation dialog
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Publish this topic to learners?');
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Published' })).toBeVisible();

  // Conflict recovery via Reload latest
  failNextSaveWithConflict = true;
  await page.getByLabel('Topic title').fill('Conflicting edit');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('alert')).toContainText('Reload the latest version before saving.');
  await page.getByRole('button', { name: 'Reload latest' }).click();
  await expect(page.getByLabel('Topic title')).toHaveValue('Chapter 1 Formulas');

  // Archive and Restore & publish
  await page.getByRole('button', { name: 'Archive topic' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Archive topic' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Archived' })).toBeVisible();
  await expect(page.getByRole('note')).toContainText('This topic is archived');
  await page.getByRole('button', { name: 'Restore & publish' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restore & publish' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Published' })).toBeVisible();

  // Preview mode: tap-to-reveal cards + Show/Hide all + Phone width toggle
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.locator('.notes-preview-frame')).toBeVisible();
  await page.locator('.notes-recall-trigger').first().click();
  await expect(page.locator('.notes-recall-answer').first()).toBeVisible();
  await page.getByRole('button', { name: 'Show all answers' }).click();
  await expect(page.locator('.notes-recall-answer')).toHaveCount(3);
  await page.getByRole('button', { name: 'Phone width' }).click();
  await expect(page.locator('.notes-preview-phone')).toBeVisible();
  await page.getByRole('button', { name: 'Hide all answers' }).click();
  await expect(page.locator('.notes-recall-answer')).toHaveCount(0);

  // English dialogue bubbles in learner preview
  await page.getByRole('tab', { name: /English/ }).click();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.locator('.notes-dialogue-turn.is-first')).toContainText('Where did you go');
  await expect(page.locator('.notes-dialogue-turn.is-other')).toContainText('I went to Bagan');

  // Myanmar language toggle keeps workspace intact
  await page.getByRole('button', { name: 'မြန်မာ', exact: true }).click();
  await expect(page.locator('.notes-preview-badge')).toContainText('သင်ယူသူ မြင်ကွင်း');

  // Mobile master-detail flow and zero horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /စာရင်းသို့/ }).click();
  await expect(page.locator('.notes-sidebar')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.locator('.notes-index-row').first().click();
  await expect(page.locator('.notes-editor-shell')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
