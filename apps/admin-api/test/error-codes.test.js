'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('payment config errors are 503 generic, upstream messages not leaked', () => {
  for (const f of ['adapters/payments/stripe.js', 'adapters/payments/paypal.js', 'adapters/payments/klarna.js', 'adapters/payments/_http.js']) {
    const src = read(f);
    assert.doesNotMatch(src, /adapterError\(`?缺少[^)]*secretKey|adapterError\('缺少 PayPal clientId|adapterError\('缺少 Klarna username/);
    assert.doesNotMatch(src, /error\?\.message \|\| `HTTP|error_description \|\||error_messages/);
  }
  assert.match(read('adapters/payments/stripe.js'), /支付暂不可用，请稍后重试', 503/);
});

test('snapshot and stocktake errors do not leak PG internals', () => {
  assert.doesNotMatch(read('catalog.js'), /版本快照保存失败.*error\?\.message/);
  const idx = read('index.js');
  assert.match(idx, /statusCode >= 500 \? \(fallback/);
  assert.match(idx, /库存数据冲突，请刷新后重试/);
});

test('B2C reservation errors carry correct status codes', () => {
  const inv = read('inventory.js');
  assert.match(inv, /预留不存在'\),\{statusCode:404\}/);
  assert.match(inv, /可用库存不足'\),\{statusCode:409\}/);
  assert.match(inv, /库存账本与仓库余额不一致'\),\{statusCode:500\}/);
});

test('bulk validates upfront, existence checks, dealer errors, uuid 400', () => {
  assert.match(read('sales-orders.js'), /不支持的批量动作/);
  assert.match(read('support-desk.js'), /会话不存在', 404/);
  assert.match(read('tech-support.js'), /条目不存在/);
  assert.match(read('dealer-extras.js'), /errors,/);
  assert.match(read('dealer-extras.js'), /经销商编号无效.*400|400.*经销商编号无效/s);
  assert.match(read('finance-reports.js'), /合作方编号无效/);
});
