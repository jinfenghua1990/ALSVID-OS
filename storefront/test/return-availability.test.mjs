import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claimedReturnQuantities } from '../src/lib/return-availability.ts';

test('pending returns reserve the full requested quantity', () => {
  const claimed = claimedReturnQuantities([{ status: 'pending', items: [{ itemId: 'line-1', quantity: 3, receivedQuantity: 0 }] }]);
  assert.equal(claimed.get('line-1'), 3);
});

test('approved returns reserve the full quantity until receipt starts', () => {
  const claimed = claimedReturnQuantities([{ status: 'approved', items: [
    { itemId: 'line-1', quantity: 2, receivedQuantity: 0 },
    { itemId: 'line-2', quantity: 1, receivedQuantity: 0 },
  ] }]);
  assert.equal(claimed.get('line-1'), 2);
  assert.equal(claimed.get('line-2'), 1);
});

test('partial receipt releases unreceived quantities and retains received quantities', () => {
  const claimed = claimedReturnQuantities([{ status: 'approved', items: [
    { itemId: 'line-1', quantity: 3, receivedQuantity: 1 },
    { itemId: 'line-2', quantity: 2, receivedQuantity: 0 },
  ] }]);
  assert.equal(claimed.get('line-1'), 1);
  assert.equal(claimed.has('line-2'), false);
});

test('rejected returns do not reserve quantities', () => {
  const claimed = claimedReturnQuantities([{ status: 'rejected', items: [{ itemId: 'line-1', quantity: 3, receivedQuantity: 0 }] }]);
  assert.equal(claimed.size, 0);
});
