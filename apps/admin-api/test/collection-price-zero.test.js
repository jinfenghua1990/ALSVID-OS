const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('catalog price display preserves a real zero EUR value', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'components', 'collection-cards.tsx'), 'utf8');
  assert.match(source, /Number\.isFinite\(amount\)&&amount>=0\?amount:null/);
  assert.match(source, /price===null\?t\.price/);
});
