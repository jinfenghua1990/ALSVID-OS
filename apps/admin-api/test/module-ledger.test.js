'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createModuleLedger } = require('../module-ledger');
const { searchProducts } = require('../global-search');
const { paramCompleteness, DEEP_PARAMS } = require('../master-data-params');

// 假 query：按 SQL 特征返回行，模拟生产探测（支付未填凭据、法定页含 TODO、
// distributor 表在且有行、整车参数缺失、停用 SKU 残留）。
function fakeQuery(sql, params) {
  if (sql.includes('to_regclass')) {
    const name = String(params[0]).replace('alsvid_v2.', '');
    return Promise.resolve([{ reg: name === 'seo_traffic_sources' ? null : name }]);
  }
  if (sql.includes('information_schema.columns')) return Promise.resolve([]); // 迁移 203 四列未应用
  if (sql.includes('FROM site_page_versions')) return Promise.resolve([{ total: 7 }]);
  if (sql.includes('FROM payment_providers')) return Promise.resolve([{ total: 6, configured: 0, enabled: 0 }]);
  if (sql.includes('FROM site_pages')) return Promise.resolve([{ total: 18, published: 0, todo: 18 }]);
  if (sql.includes('FROM products')) return Promise.resolve([
    { name: 'ALSVID A1', model: 'A1', specs: { rated_power_w: '250', max_torque: '0' } },
  ]);
  if (sql.includes('FROM skus')) return Promise.resolve([{ total: 9, disabled: 1 }]);
  if (sql.includes('FROM fields')) return Promise.resolve([{ n: 32 }]);
  if (sql.includes('count(*)')) return Promise.resolve([{ n: sql.includes('distributor_') ? 0 : 3 }]);
  return Promise.resolve([]);
}

test('module ledger derives status from live probes, never static done', async () => {
  const ledger = createModuleLedger({ query: fakeQuery, env: {} });
  const data = await ledger.collect();
  const rows = Object.fromEntries(data.groups.flatMap(g => g.rows).map(r => [r.id, r]));
  assert.equal(rows.payments.status, 'blocked'); // 旧台账误标「已完成」
  assert.match(rows.payments.evidence, /未填商户凭据/);
  assert.equal(rows['cms-decoration'].status, 'blocked'); // 装修故障在台账显形，不标 live
  assert.match(rows['cms-decoration'].evidence, /迁移 203 未应用，缺列 site_pages\.published_label/);
  assert.match(rows['cms-decoration'].evidence, /版本别名与历史版本软删除不可用/);
  assert.equal(rows['legal-pages'].status, 'blocked');
  assert.match(rows['legal-pages'].evidence, /TODO 占位符 18 页/);
  assert.equal(rows['consumer-registration'].status, 'blocked');
  assert.match(rows['consumer-registration'].evidence, /RESEND_API_KEY/);
  assert.equal(rows.procurement.status, 'live');
  assert.match(rows.procurement.evidence, /导航入口已挂工厂生产域/);
  assert.equal(rows['master-data'].status, 'ready');
  assert.match(rows['master-data'].evidence, /A1 参数 1\/\d+（待录入 \d+）/); // 0 占位不算已录
  assert.equal(rows['sku-residue'].status, 'legacy');
  assert.equal(rows['distributor-tables'].status, 'legacy');
  assert.match(rows['distributor-tables'].evidence, /无代码引用/);
  assert.equal(rows['inventory-8090'].status, 'legacy');
  assert.equal(data.counts.blocked, 4);
});

test('module ledger probe failure is unknown, not fabricated zero', async () => {
  const ledger = createModuleLedger({
    query: async () => { const e = new Error('down'); e.code = 'ECONNREFUSED'; throw e; },
    env: { ALSVID_CONSUMER_REGISTRATION: '1', RESEND_API_KEY: 'x', ALSVID_MAIL_FROM: 'a@b.c', ALSVID_REGISTRATION_SECRET: 'x'.repeat(32) },
  });
  const data = await ledger.collect();
  const rows = Object.fromEntries(data.groups.flatMap(g => g.rows).map(r => [r.id, r]));
  assert.equal(rows.payments.status, 'unknown');
  assert.equal(rows['cms-decoration'].status, 'unknown');
  assert.match(rows.payments.evidence, /ECONNREFUSED/);
  assert.equal(rows['consumer-registration'].status, 'live');
});

test('global search returns matched SKUs with colour and disabled state', () => {
  const products = [{
    id: 1, kind: 'vehicle', name: 'ALSVID A1 Ultra', shortName: 'A1 Ultra', model: 'A1',
    productType: 'EBI', status: '启用', skuCount: 1, disabledSkuCount: 1,
    specs: { max_torque: '55' }, fitments: [],
    skus: [
      { sku: 'A1-ULT-GPU-EUR', spec: 'ULT', color: 'GPU', region: 'EUR', disabled: false, attributes: {} },
      { sku: 'A1-ULT-GRN-EUR', spec: 'ULT', color: 'GRN', region: 'EUR', disabled: true, attributes: {} },
    ],
  }];
  const colors = [
    { code: 'GPU', zh: '灰紫', en: 'Grey Purple', de: 'Grau Violett' },
    { code: 'GRN', zh: '绿色', en: 'Green', de: 'Grün' },
  ];
  const bySku = searchProducts(products, [], colors, 'A1-ULT-GRN-EUR');
  assert.equal(bySku.length, 1);
  assert.equal(bySku[0].exactSku, true);
  assert.deepEqual(bySku[0].matchedSkus.map(s => [s.sku, s.colorName, s.disabled]),
    [['A1-ULT-GRN-EUR', '绿色', true]]);
  const byColour = searchProducts(products, [], colors, '灰紫');
  assert.deepEqual(byColour[0].matchedSkus.map(s => s.sku), ['A1-ULT-GPU-EUR']);
  const bySpecValue = searchProducts(products, [{ code: 'max_torque', nameZh: '最大扭矩' }], colors, '55');
  assert.equal(bySpecValue.length, 1);
  assert.equal(bySpecValue[0].matchedSkuCount, 0); // 产品级命中不冒充 SKU 命中
  assert.deepEqual(searchProducts(products, [], colors, '不存在的词'), []);
  assert.deepEqual(searchProducts(products, [], colors, '  '), []);
});

test('param completeness treats empty and zero placeholders as pending', () => {
  const empty = paramCompleteness({});
  assert.equal(empty.filled, 0);
  assert.equal(empty.total, DEEP_PARAMS.length);
  assert.ok(DEEP_PARAMS.some(p => p.code === 'max_torque'));
  assert.ok(DEEP_PARAMS.some(p => p.code === 'folded_size'));
  assert.ok(DEEP_PARAMS.some(p => p.code === 'package_weight'));
  const partial = paramCompleteness({ max_torque: '55', package_weight: '0', folded_size: '  ' });
  assert.equal(partial.filled, 1);
  assert.ok(partial.missing.some(p => p.code === 'package_weight'));
});
