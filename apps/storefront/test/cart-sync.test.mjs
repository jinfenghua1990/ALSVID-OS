import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeOwnerCart, MergeConflict, guestCartKey, readGuestCart, saveGuestChanges } from '../src/components/cart-storage.ts';
import { sharePending, bestEuroOffer } from '../src/components/purchase-cache.ts';

const bike = { productId: 'vehicle', sku: 'A1', currency: 'EUR', quantity: 1 };
const part = { ...bike, productId: 'part', sku: 'B2' };
function setup(t) {
  const entries = new Map([[guestCartKey, JSON.stringify([bike])]]);
  globalThis.localStorage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  };
  t.after(() => { delete globalThis.localStorage; });
  const state = { cart: { revision: 1, items: [] }, writes: 0 };
  state.sync = decision => mergeOwnerCart('owner', async () => structuredClone(state.cart), async req => {
    assert.equal(req.revision, state.cart.revision);
    state.writes++;
    state.cart = { revision: req.revision + 1, items: req.items };
    state.afterWrite?.();
    return structuredClone(state.cart);
  }, decision);
  return state;
}

test('lost PUT response followed by reload never doubles quantities', async t => {
  const s = setup(t);
  s.afterWrite = () => { throw Error('timeout'); };
  await assert.rejects(s.sync(), /timeout/);
  assert.deepEqual(readGuestCart(), [bike]);
  assert.deepEqual((await s.sync()).items, [bike]);
  assert.equal(s.writes, 1);
  assert.deepEqual(readGuestCart(), []);
});

test('concurrent new SKU and quantity increments survive transfer', async t => {
  const s = setup(t);
  s.afterWrite = () => saveGuestChanges([bike], [{...bike,quantity:3},part]);
  await s.sync();
  assert.deepEqual(readGuestCart(), [{...bike,quantity:2},part]);
  assert.throws(() => saveGuestChanges([bike], []), /cart changed/);
  s.afterWrite = null;
  assert.deepEqual((await s.sync()).items, [{...bike,quantity:3},part]);
  assert.deepEqual(readGuestCart(), []);
});

test('later server edits require review and invalidate a stale decision', async t => {
  const s = setup(t);
  s.afterWrite = () => { throw Error('timeout'); };
  await assert.rejects(s.sync());
  s.cart = { revision: 3, items: [part] };
  let review;
  await assert.rejects(s.sync(), error => { review = error.review; return error instanceof MergeConflict; });
  s.cart.revision++;
  await assert.rejects(s.sync({review, add:true}), error => { review = error.review; return error instanceof MergeConflict; });
  assert.equal(s.writes, 1);
  s.afterWrite = null;
  assert.deepEqual((await s.sync({review,add:true})).items, [part,bike]);
});

test('concurrent catalog reads share work, retries and later reads fetch fresh price and stock', async () => {
  const cache = new Map();
  let calls = 0;
  const load = () => sharePending(cache, 'A1|de', async () => ++calls === 1
    ? { price:2999, available:true } : { price:2799, available:false });
  const first = load();
  assert.equal(load(), first);
  assert.equal((await first).price, 2999);
  assert.deepEqual(await load(), {price:2799,available:false});
  await assert.rejects(sharePending(cache, 'A1|de', async () => { throw Error('offline'); }));
  assert.equal(cache.size, 0);
  assert.equal(bestEuroOffer([{currency:'USD',unitPrice:'1'}, {currency:'EUR',unitPrice:''},
    {currency:'EUR',unitPrice:'2999'}, {currency:'EUR',unitPrice:'2799'}]).unitPrice, '2799');
});

test('a published EUR zero remains visible without treating missing data as zero', () => {
  const zero = { currency:'EUR', unitPrice:'0.00' };
  assert.equal(bestEuroOffer([{currency:'EUR',unitPrice:'12.99'}, zero]), zero);
  assert.equal(bestEuroOffer([{currency:'EUR',unitPrice:' '}, {currency:'EUR',unitPrice:null}]), undefined);
});
