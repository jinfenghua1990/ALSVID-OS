'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { siteSearchTextValues, siteSearchRows, siteSearchBatches, siteSearchExcerpt } = require('../../storefront/src/lib/site-search.js');

test('site search keeps every public page in the requested locale and bounds concurrent fetches', () => {
  const rows = Array.from({ length: 45 }, (_, index) => ({ locale: 'zh', path: `/page-${index}` }));
  rows.push({ locale: 'en', path: '/other' }, { locale: 'zh', path: '/' });
  const result = siteSearchRows(rows, 'zh');
  assert.equal(result.length, 45);
  assert.equal(result.some(row => row.path === '/other' || row.path === '/'), false);
  const batches = siteSearchBatches(result);
  assert.equal(batches.flat().length, result.length);
  assert.equal(Math.max(...batches.map(batch => batch.length)), 5);
});

test('site search extracts readable copy but skips identifiers and media paths', () => {
  assert.deepEqual(siteSearchTextValues({ title: 'Bike', href: '/hidden', imageId: 'asset-1', details: ['carbon'] }), ['Bike', 'carbon']);
  assert.deepEqual(siteSearchTextValues({ answer: 'Battery service', skuUuid: 'private-key', imageUrl: 'https://cdn.example/image.jpg' }), ['Battery service', 'https://cdn.example/image.jpg']);
});

test('site search returns a bounded matching excerpt', () => {
  assert.equal(siteSearchExcerpt(['A'.repeat(300), 'Find the bike here'], 'bike'), 'Find the bike here');
  assert.equal(siteSearchExcerpt(['bike'.padEnd(220, 'x')], 'bike').length, 180);
});
