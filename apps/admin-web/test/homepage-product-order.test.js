import test from 'node:test';
import assert from 'node:assert/strict';
import { moveHomepageProduct, orderHomepageProductIds } from '../src/pages/homepage-product-order.js';

test('车型选项变化时保留已选顺序并把新车型追加到末尾', () => {
  assert.deepEqual(orderHomepageProductIds(['a', 'b'], ['b', 'c']), ['b', 'c']);
});

test('首页车型顺序可以单独调整并在边界保持不变', () => {
  const ids = ['a', 'b', 'c'];
  assert.deepEqual(moveHomepageProduct(ids, 1, -1), ['b', 'a', 'c']);
  assert.equal(moveHomepageProduct(ids, 0, -1), ids);
});
