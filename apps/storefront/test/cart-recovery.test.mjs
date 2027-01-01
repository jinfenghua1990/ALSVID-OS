import assert from 'node:assert/strict';
import test from 'node:test';
import { cartLineKey, cartLineState, catalogLineMissing, matchesSubmittedCart, clearPendingGuestRequest } from '../src/components/cart-storage.ts';

const bike = { productId: 'a', sku: 'b:c', currency: 'EUR', quantity: 2 };
const part = { productId: 'a:b', sku: 'c', currency: 'EUR', quantity: 1 };

test('removing a line removes its draft and keeps the other line editable', () => {
  const drafts = { [cartLineKey(bike)]: '3', [cartLineKey(part)]: '5' };
  assert.deepEqual(cartLineState([part], drafts), { [cartLineKey(part)]: '5' });
  assert.deepEqual(cartLineState([], drafts), {});
});

test('missing catalog item stays removable but outages must trigger retry', () => {
  assert.equal(catalogLineMissing(200, 200), false);
  assert.equal(catalogLineMissing(404, 200), true);
  assert.equal(catalogLineMissing(200, 410), true);
  assert.throws(() => catalogLineMissing(404, 503));
  assert.throws(() => catalogLineMissing(429, 200));
});

test('confirmation only clears the exact submitted bag, independent of row order', () => {
  assert.equal(matchesSubmittedCart([bike, part], [part, { ...bike, unitPrice: '10.00' }]), true);
  assert.equal(matchesSubmittedCart([bike, part], [bike]), false);
  assert.equal(matchesSubmittedCart([bike], [{ ...bike, quantity: 3 }]), false);
  assert.equal(matchesSubmittedCart([bike], [{ ...bike, currency: 'CNY' }]), false);
  assert.equal(matchesSubmittedCart([bike, part], [bike, bike]), false);
  assert.equal(matchesSubmittedCart([bike], undefined), false);
});

test('confirming an earlier order cannot remove a later pending request or recovery key', () => {
  const active = 'alsvid-guest-order-active-token-v1';
  const entries = new Map([[active,'new'],['alsvid-guest-order-request-v1:new','2'],['alsvid-guest-order-request-v1:old','1'],['alsvid-guest-order-token-v1:2','new']]);
  const storage = { getItem: k => entries.get(k), removeItem: k => entries.delete(k) };
  clearPendingGuestRequest(storage, '1', 'old');
  clearPendingGuestRequest(storage, '1', 'new');
  assert.equal(entries.get(active), 'new');
  assert.equal(entries.get('alsvid-guest-order-request-v1:new'), '2');
  clearPendingGuestRequest(storage, '2', 'new');
  assert.deepEqual([...entries], [['alsvid-guest-order-token-v1:2','new']]);
});
