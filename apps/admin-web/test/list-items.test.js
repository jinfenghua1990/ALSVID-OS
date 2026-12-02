import test from 'node:test';
import assert from 'node:assert/strict';
import { moveListItem } from '../src/pages/list-items.js';

test('列表项可以按顺序上移和下移', () => {
  const items = ['first', 'second', 'third'];
  assert.deepEqual(moveListItem(items, 1, -1), ['second', 'first', 'third']);
  assert.deepEqual(moveListItem(items, 1, 1), ['first', 'third', 'second']);
});

test('列表项到达边界时保持原列表', () => {
  const items = ['first', 'second'];
  assert.equal(moveListItem(items, 0, -1), items);
  assert.equal(moveListItem(items, 1, 1), items);
});
