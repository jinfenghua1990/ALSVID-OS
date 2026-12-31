'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const readWeb = f => fs.readFileSync(path.join(__dirname, '..', '..', 'admin-web', 'src', 'pages', f), 'utf8');

// 导出/列表静默截断回归：有界集合不设 LIMIT，无界集合必须回传 total/limit 并在前端显形。
test('bounded exports and lists carry no silent LIMIT', () => {
  assert.doesNotMatch(read('dealer-extras.js'), /LIMIT (100|200)/); // 对账单 CSV + 企业列表
  assert.doesNotMatch(read('procurement.js'), /created_at DESC LIMIT 200/); // 询价/采购单
  assert.doesNotMatch(read('dealer-applications.js'), /LIMIT 500/);
  assert.match(read('dealer-applications.js'), /status='pending' THEN created_at END ASC/); // 待审先来先审
  assert.doesNotMatch(read('sales-orders.js'), /ORDER BY v\.created_at DESC LIMIT 500/); // 整车台账汇总/导出
  assert.doesNotMatch(read('finance-reports.js'), /LIMIT (60|120)/); // 税务/现金流月度聚合
});

test('unbounded lists return totals and the UI surfaces truncation', () => {
  const inv = read('inventory.js');
  assert.match(inv, /return\{rows:skuRows,total:skuTotal,limit:500\}/);
  assert.match(inv, /total:skuTotal\+otherTotal,limit:500/);
  assert.match(inv, /ORDER BY \(s\.status='OPEN'\) DESC/); // OPEN 盘点批次不被挤出
  assert.match(inv, /totals:totals\.rows\[0\]/);
  assert.match(readWeb('WarehouseLogisticsPage.jsx'), /ledgerTotal>data\.ledger\.length/);
  assert.match(readWeb('StocktakePage.jsx'), /data\.totals\?\.counts/);
});

test('finance summary totals cover reference dropdowns too', () => {
  const fin = read('finance.js');
  for (const key of ['fxRates', 'landedBatches', 'purchaseOrders', 'commerceOrders', 'shipments']) {
    assert.match(fin, new RegExp(`AS ${key}`));
    assert.match(fin, new RegExp(`${key}:\\d+`));
  }
  const page = readWeb('FinancePage.jsx');
  for (const key of ['fxRates', 'landedBatches', 'purchaseOrders', 'commerceOrders', 'shipments']) {
    assert.match(page, new RegExp(`data\\.totals\\.${key}`));
  }
});

test('marketing GMC counts are aggregates, UTM limit is labelled', () => {
  const mkt = read('marketing-reports.js');
  assert.match(mkt, /count\(\*\) FILTER \(WHERE status='published'\)/);
  assert.match(mkt, /utmLimit: 50/);
  assert.match(readWeb('MarketingReports.jsx'), /Top \{data\.utmLimit/);
});
