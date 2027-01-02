import test from 'node:test';
import assert from 'node:assert/strict';
import { withCartLock, ownerCartUrl, guestCartKey } from '../src/components/cart-storage.ts';

test('fallback serializes both async and sync callbacks and recovers after rejection', async t => {
  useNavigator(t, {});
  const events = [];
  const first = withCartLock(async () => {
    events.push(1);
    await Promise.resolve();
    events.push(2);
    throw Error('rejected');
  });
  const second = withCartLock(() => { events.push(3); return 7; });
  await assert.rejects(first, /rejected/);
  assert.equal(await second, 7);
  assert.deepEqual(events, [1,2,3]);
});

test('Web Locks unwrap sync and async results and propagate errors', async t => {
  useNavigator(t, {locks:{request: async (key, task) => {
    assert.equal(key, guestCartKey);
    return task();
  }}});
  assert.equal(await withCartLock(() => 1), 1);
  assert.equal(await withCartLock(async () => 2), 2);
  await assert.rejects(withCartLock(() => { throw Error('blocked'); }), /blocked/);
  assert.equal(ownerCartUrl('a&b'), '/api/portal/storefront/cart?expectedAccountId=a%26b');
});

function useNavigator(t, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable:true, value });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
    else delete globalThis.navigator;
  });
}
