import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeSiteSearchQuery, siteSearchExcerpt } from '../src/lib/site-search.js';

const readSrc = (rel) => fs.readFileSync(path.join(process.cwd(), 'src', rel), 'utf8');

test('search query cleaning: repeated ?q= params no longer crash the page', () => {
  assert.equal(normalizeSiteSearchQuery(['A1', 'L1']), 'A1');
  assert.equal(normalizeSiteSearchQuery(undefined), '');
  assert.equal(normalizeSiteSearchQuery(42), '');
  assert.equal(normalizeSiteSearchQuery('  A1   Ultra  '), 'A1 Ultra');
  assert.equal(normalizeSiteSearchQuery('a\u0007b\u001fc'), 'a b c');
  assert.equal(normalizeSiteSearchQuery('x'.repeat(200)).length, 120);
});

test('search excerpt is centred on the match, not the start of a long text', () => {
  const long = 'x'.repeat(300) + 'Needle' + 'y'.repeat(300);
  const excerpt = siteSearchExcerpt([long], 'needle');
  assert.ok(excerpt.includes('Needle'));
  assert.ok(excerpt.startsWith('…') && excerpt.endsWith('…'));
  assert.equal(siteSearchExcerpt(['short text'], 'short'), 'short text');
});

test('dealer contact form does not leak server error text to visitors', () => {
  const src = readSrc('app/[locale]/dealers/dealers-view.tsx');
  assert.ok(!src.includes('err.message'), 'raw server message must not be shown');
  assert.ok(src.includes('role="alert"'));
  assert.ok(src.includes('htmlFor="dealer-apply-companyName"'));
  assert.ok(src.includes('AbortSignal.timeout(15_000)'));
});

test('cart quantity and checkout validation give trilingual feedback', () => {
  const src = readSrc('components/cart-actions.tsx');
  for (const hint of ['Bitte eine Menge zwischen 1 und 100', 'Enter a quantity between 1 and 100', '请输入 1 到 100']) {
    assert.ok(src.includes(hint), hint);
  }
  assert.ok(src.includes('qtyMessage(raw)') && src.includes('lineErrors[key]'), 'invalid cart quantity errors near the line, not silent');
  assert.ok(src.includes('trimmedDelivery'), 'whitespace-only delivery fields are rejected client-side');
  assert.ok(src.includes("autoComplete={{name:'name'"), 'checkout fields carry autocomplete tokens');
});

test('account shell distinguishes load failure from signed-out', () => {
  const src = readSrc('components/account/account-shell.tsx');
  assert.ok(src.includes("'error'"));
  assert.ok(src.includes("status === 401 || status === 403 ? 'guest' : 'error'"));
});
