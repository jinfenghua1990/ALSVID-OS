// UNIT_TEST_NO_DATABASE
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { searchProducts } = require('../global-search');
const { ANOMALY_CHECKS } = require('../order-overview');
const { validateEntry } = require('../tech-support');

const products = [
  { id: 1, kind: 'vehicle', name: 'ALSVID A1 Ultra', shortName: 'A1 Ultra', model: 'A1', productType: 'EBI', status: '启用', skuCount: 2,
    specs: { max_torque: '55', range: '550' }, fitments: [],
    skus: [
      { sku: 'A1-ULT-GPU-EUR', spec: 'ULT', color: 'GPU', region: 'EUR', disabled: false, attributes: {} },
      { sku: 'A1-ULT-GRN-EUR', spec: 'ULT', color: 'GRN', region: 'EUR', disabled: true, attributes: {} },
    ] },
  { id: 2, kind: 'vehicle', name: 'ALSVID L1 Pro', shortName: 'L1 Pro', model: 'L1', productType: 'EBI', status: '启用', skuCount: 1,
    specs: { max_torque: '155' }, fitments: [],
    skus: [{ sku: 'L1-PRO-PUR-EUR', spec: 'PRO', color: 'PUR', region: 'EUR', disabled: false, attributes: {} }] },
];
const colors = [{ code: 'GPU', zh: '灰紫', en: 'Grey Purple' }, { code: 'GRN', zh: '绿色', en: 'Green' }];
const fields = [{ code: 'max_torque', nameZh: '最大扭矩' }, { code: 'range', nameZh: '续航' }];

test('搜索匹配收窄：短代码/数字/字段名不再子串命中全表', () => {
  assert.deepEqual(searchProducts(products, fields, colors, 'EU'), []); // 地区代码只精确
  assert.deepEqual(searchProducts(products, fields, colors, 'e'), []); // 单字符不子串扫全表
  assert.deepEqual(searchProducts(products, fields, colors, '最大扭矩'), []); // 字段名本身不命中
  const byValue = searchProducts(products, fields, colors, '55');
  assert.deepEqual(byValue.map(r => r.id), [1]); // 55 不命中 550/155
  const byModel = searchProducts(products, fields, colors, 'A1');
  assert.deepEqual(byModel.map(r => r.id), [1]); // token 前缀，不带出 L1
  assert.equal(searchProducts(products, fields, colors, 'EUR').length, 2); // 精确代码仍可查
  assert.deepEqual(searchProducts(products, fields, colors, '灰紫')[0].matchedSkus.map(s => s.sku), ['A1-ULT-GPU-EUR']);
  assert.deepEqual(searchProducts(products, fields, colors, '不存在的词'), []); // 无结果为空数组，前端显示空态
});

test('待报价从提交起计入 AI 提醒，与超期标红不重复计数', () => {
  const byKey = Object.fromEntries(ANOMALY_CHECKS.map(([key, level, chain, title, sql]) => [key, { level, chain, title, sql }]));
  for (const key of ['sf-pending-quote', 'dl-pending-quote']) {
    assert.ok(byKey[key], key);
    assert.equal(byKey[key].level, 'amber');
    assert.match(byKey[key].sql, /status='submitted'/);
    assert.match(byKey[key].sql, />= now\(\) - interval '3 days'/);
  }
  for (const key of ['sf-stale-quote', 'dl-stale-quote']) {
    assert.equal(byKey[key].level, 'red');
    assert.match(byKey[key].sql, /< now\(\) - interval '3 days'/);
  }
  const keys = ANOMALY_CHECKS.map(([key]) => key);
  assert.equal(new Set(keys).size, keys.length);
  for (const key of keys) assert.match(key, /^[a-z0-9-]{1,64}$/); // ack 键格式
});

test('技术支持保存校验：按类型要求链接/内容', () => {
  assert.throws(() => validateEntry({ kind: 'manual', title: '手册' }), /必须填写链接/);
  assert.throws(() => validateEntry({ kind: 'download', title: '固件', body: '说明' }), /必须填写链接/);
  assert.throws(() => validateEntry({ kind: 'faq', title: '怎么折叠' }), /必须填写内容/);
  assert.throws(() => validateEntry({ kind: 'diagnosis', title: '电机异响', url: 'https://example.com' }), /必须填写内容/);
  assert.throws(() => validateEntry({ kind: 'faq', title: '  ', body: '内容' }), /标题必填/);
  assert.throws(() => validateEntry({ kind: 'manual', title: '手册', url: 'ftp://x' }), /http\(s\)/);
  assert.throws(() => validateEntry({ kind: 'bogus', title: 'x', body: 'y' }), /类型无效/);
  const ok = validateEntry({ kind: 'manual', title: ' A1 手册 ', url: 'https://example.com/a1.pdf' });
  assert.equal(ok.title, 'A1 手册');
  assert.equal(ok.model, '通用');
  assert.equal(ok.status, 'published');
});
