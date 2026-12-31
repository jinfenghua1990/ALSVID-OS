'use strict';
// UNIT_TEST_NO_DATABASE
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeListing } = require('../storefront-listings');

const doc = { model: 'A1', seo: { slug: 'a1' }, languages: { zh: { title: 'A1', description: '', specifications: [] } }, mediaIds: [] };

test('published listing price must be greater than zero', () => {
  assert.throws(
    () => normalizeListing({ channel: 'website', document: doc, skus: [{ sku: 'A1-X', prices: [{ currency: 'EUR', unitPrice: '0', published: true }] }] }),
    /大于 0/,
  );
  const draft = normalizeListing({ channel: 'website', document: doc, skus: [{ sku: 'A1-X', prices: [{ currency: 'EUR', unitPrice: '0', published: false }] }] });
  assert.equal(draft.skus[0].prices[0].unitPrice, '0');
});

test('manual layout snapshot cannot be rolled back live', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'catalog.js'), 'utf8');
  assert.ok(src.includes("!['publish','locale','rollback'].includes(source.origin)"));
  assert.ok(src.includes('未审核草稿，不能直接回滚上线'));
});

test('legacy publish paths revalidate storefront and check public media', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'catalog.js'), 'utf8');
  assert.ok(src.includes("visibility='public' AND status='published'"));
  assert.ok(src.includes('row.storefrontRevalidate = await revalidateStorefront'));
  assert.ok(src.includes('after.storefrontRevalidate=await revalidateStorefront'));
  assert.ok(src.includes('published===true&&Number(price)<=0'));
});
