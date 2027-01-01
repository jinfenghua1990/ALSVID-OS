'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('finance void/reverse take the allocation advisory locks', () => {
  const fin = read('finance.js');
  assert.match(fin, /finance-obligation:\$\{String\(id\)\.toLowerCase\(\)\}/);
  assert.match(fin, /finance-payment:\$\{String\(id\)\.toLowerCase\(\)\}/);
});

test('landed-cost writes lock the batch and require DRAFT', () => {
  const fin = read('finance.js');
  const locks = fin.match(/finance_landed_cost_batches WHERE id=\$1 FOR UPDATE/g) || [];
  assert.ok(locks.length >= 5, `expected >=5 batch locks, got ${locks.length}`); // add/allocate/delete/distribute/finalize
});

test('SKU price upserts bump offer revision', () => {
  for (const f of ['postgres-products.js', 'create-complete.js']) {
    assert.match(read(f), /revision=storefront_offers\.revision\+1/);
  }
});

test('home layout publish paths bump draft version', () => {
  const cat = read('catalog.js');
  const bumps = cat.match(/version=version\+1/g) || [];
  assert.ok(bumps.length >= 6, `expected >=6 version bumps, got ${bumps.length}`); // save + 5 publish paths
  assert.match(cat, /version AS "draftVersion"/);
});

test('asset update rejects stale merge, refund serializes per order', () => {
  assert.match(read('asset-library.js'), /locked\.updatedAt.*before\.updatedAt.*409/s);
  const pay = read('payments.js');
  assert.match(pay, /pg_advisory_xact_lock\(hashtextextended/);
  assert.match(pay, /online-refund:/);
  assert.match(pay, /refundInFlight[\s\S]*COMMIT[\s\S]*adapter\.refund\(/);
});
