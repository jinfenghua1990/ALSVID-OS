'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../db-pool');

test('product-template draft review loads only the requested page, language and revision', async t => {
  const cmsPath = require.resolve('../cms');
  const createPool = db.createPool;
  const calls = [];
  const pageId = '01966a1b-c8d0-7000-8000-000000000099';
  const revision = 7;
  db.createPool = () => ({
    async query(sql, args) {
      calls.push(args);
      assert.match(sql, /draft AS document/);
      assert.match(sql, /id=\$1 AND locale=\$2/);
      assert.match(sql, /page_type='product_template' AND status='active' AND draft IS NOT NULL AND revision=\$4/);
      const [id, locale, , expectedRevision] = args;
      return { rows: id === pageId && locale === 'de' && expectedRevision === revision
        ? [{ id, name: 'Freigegebene Entwurfsvorschau', document: { blocks: [] }, seo: {}, isProductSpecific: false }]
        : [] };
    },
    async end() {},
  });
  delete require.cache[cmsPath];
  t.after(() => { db.createPool = createPool; delete require.cache[cmsPath]; });

  const store = require('../cms').createCmsStore('synthetic-only');
  t.after(() => store.close());
  const options = { draft: true, pageId, expectedRevision: revision };
  const draft = await store.publicProductTemplate('de', '', options);
  assert.equal(draft.id, pageId);
  assert.equal(draft.preview, 'draft');
  assert.equal(draft.locale, 'de');
  assert.deepEqual(draft.blocks, []);
  assert.equal(await store.publicProductTemplate('de', '', { ...options, expectedRevision: revision - 1 }), null);
  assert.equal(await store.publicProductTemplate('zh', '', options), null);
  assert.deepEqual(calls, [[pageId, 'de', '', 7], [pageId, 'de', '', 6], [pageId, 'zh', '', 7]]);
});

test('product master fallback works without a published template and omits unapproved or missing fields', async t => {
  const cmsPath = require.resolve('../cms');
  const createPool = db.createPool;
  const activeId = 'p-a1';
  const calls = [];
  const field = (code, overrides = {}) => ({
    code, enabled: true, level: 'product', shopVisible: true, templates: ['EBI'], nameDe: code, ...overrides,
  });
  const fields = [
    field('folding_time', {unit: 's'}),
    field('folded_size'),
    field('vehicle_weight', {shopVisible: false}),
    field('weight_belt', {shopVisible: false}),
    field('unfolded_size'),
    field('range'),
  ];
  db.createPool = () => ({
    async query(sql, args) {
      calls.push({sql, args});
      if (sql.includes('information_schema.columns')) return { rows: [] }; // 迁移203未应用：无 deleted_at 列
      if (sql.includes('FROM site_pages') || sql.includes('FROM site_page_versions')) return { rows: [] };
      if (sql.includes('FROM products p JOIN storefront_listings l')) {
        assert.match(sql, /l\.channel='website'/);
        assert.match(sql, /published IS NOT NULL/);
        assert.match(sql, /p\.status='启用'/);
        assert.match(sql, /p\.deleted_at IS NULL/);
        assert.match(sql, /published->'languages' \? \$2/);
        return { rows: (args[0] === activeId && args[1] === 'de') ? [{
          productType: 'EBI', specs: {
            folding_time: 15, folded_size: '80 × 45 × 70 cm', vehicle_weight: 14.5, weight_belt: 13.5,
            unfolded_size: '', range: 70, _dataNotes: ['private'],
          },
        }] : [] };
      }
      if (sql.includes('FROM fields')) {
        assert.match(sql, /shop_visible=true/);
        return { rows: fields };
      }
      if (sql.includes('FROM asset_links')) return { rows: [] };
      assert.fail('Unexpected query: ' + sql);
    },
    async end() {},
  });
  delete require.cache[cmsPath];
  t.after(() => { db.createPool = createPool; delete require.cache[cmsPath]; });
  const {createCmsStore, performanceOf, performanceSpecifications} = require('../cms');
  const store = createCmsStore('synthetic-only');
  t.after(() => store.close());

  const result = await store.publicProductTemplate('de', activeId);
  assert.deepEqual(result.performance.fieldCodes, ['@foldtime', '@folded', '@weight', '@unfolded']);
  assert.deepEqual(result.performanceSpecs.map(row => [row.code, row.value]), [
    ['folding_time', '15'], ['folded_size', '80 × 45 × 70 cm'],
  ]);
  assert.deepEqual(result.masterSpecs.map(row => row.code), ['folding_time', 'folded_size', 'range']);
  assert.deepEqual(result.blocks, []);
  assert.equal(await store.publicProductTemplate('zh', activeId), null);
  assert.equal(await store.publicProductTemplate('de', 'disabled-model'), null);
  assert.equal(await store.publicProductTemplate('de'), null);

  const guardCalls = calls.length;
  assert.equal(await store.publicProductTemplate('de', activeId, {version: 1}), null);
  assert.match(calls[guardCalls].sql, /information_schema\.columns/);
  assert.match(calls[guardCalls + 1].sql, /FROM site_page_versions/);
  assert.ok(!calls[guardCalls + 1].sql.includes('v.deleted_at'), '缺列时不得引用 deleted_at');
  assert.equal(calls.length, guardCalls + 2);

  const explicit = performanceOf({fieldCodes: ['@range', '@frame', '@weight', '@folded']});
  const approvedFields = [...fields, field('frame_material')];
  const parts = {productType: 'EBI', specs: {range: 80, frame_material: 'Carbon', vehicle_weight: 14.5, folded_size: '80 cm'}};
  assert.deepEqual(performanceSpecifications(parts, approvedFields, 'de', explicit).map(row => row.code),
    ['range', 'frame_material', 'folded_size']);
  assert.deepEqual(performanceSpecifications(parts, approvedFields, 'de', {...explicit, showParameters: false}), []);
});

test('default core slots display public measurements in order without reusing a field', () => {
  const {performanceOf,performanceSpecifications} = require('../cms');
  const codes=['folding_time','folded_size','vehicle_weight','unfolded_size'];
  const fields=codes.toReversed().map(code=>({code,enabled:true,shopVisible:true,level:'product',templates:['EBI']}));
  const product={productType:'EBI',specs:{folding_time:12,folded_size:'80 cm',vehicle_weight:15,unfolded_size:'150 cm'}};
  assert.deepEqual(performanceSpecifications(product,fields,'en',performanceOf(null)).map(x=>x.code),codes);
});
