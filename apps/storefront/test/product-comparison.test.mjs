import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleComparisonIds } from '../src/lib/product-comparison.ts';

test('comparison selection discards products hidden by the current catalog filter', () => {
  assert.deepEqual(visibleComparisonIds(['bike-a', 'bike-b', 'bike-c'], ['bike-b']), ['bike-b']);
});

test('comparison selection keeps visible products and preserves their selection order', () => {
  assert.deepEqual(visibleComparisonIds(['bike-b', 'bike-a'], ['bike-a', 'bike-b', 'bike-c']), ['bike-b', 'bike-a']);
});
