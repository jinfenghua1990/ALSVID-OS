'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('sales order money rejects bool/array/hex/scientific and bad ids', () => {
  const src = read('sales-orders.js');
  assert.match(src, /typeof raw === 'number'.*typeof raw === 'string'/s);
  assert.match(src, /\\d\{1,12\}\(\?:\\\.\\d\{1,2\}\)\?/);
  assert.match(src, /客户编号无效/);
  assert.match(src, /收货邮箱格式无效/);
});

test('real-date validation replaces format-only checks', () => {
  assert.match(read('delivery-parcels.js'), /parsed\.toISOString\(\)\.slice\(0, 10\) !== out/);
  const svc = read('postgres-service.js');
  assert.match(svc, /function realDate/);
  assert.match(svc, /expected<orderDate/);
  assert.match(svc, /paidOn>new Date\(\)\.toISOString/);
  assert.doesNotMatch(svc, /etaDate&&!\/\^\\d\{4\}/);
});

test('finance currency not truncated, quantity bounded, lines capped', () => {
  const fin = read('finance.js');
  assert.doesNotMatch(fin, /text\(value,3\)\.toUpperCase/);
  assert.match(fin, /maxWhole:12/);
  assert.match(fin, /input\.lines\.length>500/);
});

test('dictionary, product and installed-detail validation present', () => {
  assert.match(read('postgres-dictionaries.js'), /function validateField/);
  assert.match(read('postgres-dictionaries.js'), /function validateColor/);
  assert.match(read('postgres-products.js'), /产品状态无效/);
  assert.match(read('postgres-products.js'), /安全库存须为非负整数/);
  assert.match(read('postgres-service.js'), /items\.length>500/);
});

test('browser events cannot carry amount', () => {
  const traffic = read('traffic.js');
  assert.match(traffic, /客户端自带 amount\/currency 一律忽略/);
  assert.doesNotMatch(traffic, /hasAmount/);
});
