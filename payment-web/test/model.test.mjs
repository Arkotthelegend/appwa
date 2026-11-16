import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evidenceForm, money, statusText, transferTime } from '../src/model.ts';

function values() {
  const form = new FormData();
  form.set('amount', '3000');
  form.set('paidAt', '2025-01-03T20:35');
  form.set('confirmed', 'on');
  form.set('screenshot', new File(['fixture'], 'receipt.png', { type: 'image/png' }));
  return form;
}

test('transfer time is explicitly Myanmar time', () => {
  assert.equal(transferTime('2025-01-03T20:35'), '2025-01-03T14:05:00.000Z');
  assert.throws(() => transferTime('2025-01-03T20:35Z'));
});

test('initial evidence includes the claimed amount and uses the same supplied retry key', () => {
  const form = values();
  const upload = evidenceForm(form, 'same-request', false);
  assert.deepEqual(JSON.parse(upload.get('details')), {
    requestId: 'same-request', amountClaimedMmk: 3000, paymentDate: '2025-01-03T14:05:00.000Z', confirmed: true,
  });
  assert.equal(upload.get('screenshot').name, 'receipt.png');
  assert.equal(evidenceForm(form, 'same-request', false).get('details'), upload.get('details'));
});

test('invalid amount, missing confirmation and unsupported or oversized evidence fail locally', () => {
  const form = values();
  form.set('amount', '30.5');
  assert.throws(() => evidenceForm(form, 'id', false));
  form.set('amount', '3000');
  form.delete('confirmed');
  assert.throws(() => evidenceForm(form, 'id', false));
  form.set('confirmed', 'on');
  form.set('screenshot', new File(['fixture'], 'receipt.gif', { type: 'image/gif' }));
  assert.throws(() => evidenceForm(form, 'id', false));
  form.set('screenshot', new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' }));
  assert.throws(() => evidenceForm(form, 'id', false));
});

test('an amendment keeps the original receipt details and statuses use Myanmar Unicode', () => {
  const form = values();
  form.set('notes', 'ထပ်မံ ပူးတွဲထားပါသည်။');
  const upload = evidenceForm(form, 'amend-id', true);
  assert.deepEqual(JSON.parse(upload.get('details')), { requestId: 'amend-id', notes: 'ထပ်မံ ပူးတွဲထားပါသည်။' });
  assert.match(statusText.SUBMITTED, /[\u1000-\u109f]/u);
  assert.match(money(3000), /ကျပ်/u);
});
