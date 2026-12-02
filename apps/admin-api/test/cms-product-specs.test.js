const { test } = require('node:test');
const assert = require('node:assert/strict');
const { publicProductSpecifications } = require('../cms');
const { normalizeListing } = require('../storefront-listings');

test('listing drafts keep four per-language references and omit an all-inherited selection', () => {
  const input = codes => ({ channel: 'website', slug: 'bike', skus: [], document: {
    model: 'A1', mediaIds: [], seo: { slug: 'bike' }, languages: {
      de: { title: 'Rad', description: '', specifications: [], design: { coreFieldCodes: codes } },
      en: { title: 'Bike', description: '', specifications: [], design: { coreFieldCodes: [null, 'weight', null, null] } },
    },
  } });
  const codes = ['road_legal', null, 'frame_material', null];
  const result = normalizeListing(input(codes)).document.languages;
  assert.deepEqual(result.de.design.coreFieldCodes, codes);
  assert.deepEqual(result.en.design.coreFieldCodes, [null, 'weight', null, null]);
  assert.equal(normalizeListing(input([null, null, null, null])).document.languages.de.design.coreFieldCodes, undefined);
  for (const malformed of [['weight'], ['weight', 'weight', null, null], ['_internal', null, null, null], [0, null, null, null]]) {
    assert.throws(() => normalizeListing(input(malformed)), /P01-02/);
  }
});

test('vehicle parameters come from the published vehicle even without a CMS template, and review uses the requested revision', async t => {
  const id = '01954f2a-3a7b-7d91-8c4d-123456789abc';
  const dictionary = [
    { code: 'weight', nameDe: 'Gewicht', nameEn: 'Weight', nameZh: '重量', type: 'number', unit: 'kg' },
    { code: 'street_legal', nameDe: 'Straßenzulassung', nameEn: 'Street legal', nameZh: '道路合规', type: 'boolean' },
    { code: 'frame_material', nameDe: 'Rahmenmaterial', nameEn: 'Frame material', nameZh: '车架材质', type: 'enum', options: [{ value: 'carbon', labelDe: 'Kohlefaser', labelEn: 'Carbon fibre', labelZh: '碳纤维' }] },
    { code: 'empty', nameDe: 'Leer' },
    { code: 'internal', shopVisible: false },
  ].map(field => ({ level: 'product', enabled: true, shopVisible: true, templates: ['EBI'], ...field }));
  const product = { productType: 'EBI', specs: { weight: 0, street_legal: false, frame_material: 'carbon', empty: ' ', internal: 'secret' } };
  const document = { blocks: [], modules: { performance: { fieldCodes: ['street_legal', 'weight', 'frame_material', 'empty'] } } };
  const pool = { async query(sql, params) {
    if (sql.includes('draft AS document')) {
      assert.match(sql, /WHERE id=\$1 AND locale=\$2 .*revision=\$4/);
      const [pageId, locale, productPath, revision] = params;
      return { rows: pageId === id && locale === 'de' && productPath === '/products/bike' && revision === 8 ? [{ id, document, isProductSpecific: true }] : [] };
    }
    if (sql.includes('published AS document')) return { rows: [] };
    if (sql.includes('SELECT p.specs')) {
      assert.match(sql, /l\.published IS NOT NULL/);
      assert.match(sql, /l\.published->'languages' \? \$2/);
      return { rows: params[0] === 'bike' ? [product] : [] };
    }
    if (sql.includes('FROM fields')) {
      assert.match(sql, /data_type AS type,unit,options/);
      assert.match(sql, /enabled=true AND shop_visible=true AND level='product'/);
      return { rows: dictionary.filter(field => field.shopVisible) };
    }
    if (sql.includes('FROM asset_links')) return { rows: [] };
    assert.fail(sql);
  } };
  const poolFile = require.resolve('../db-pool');
  const cmsFile = require.resolve('../cms');
  const oldPool = require.cache[poolFile];
  const oldCms = require.cache[cmsFile];
  t.after(() => {
    require.cache[poolFile] = oldPool;
    require.cache[cmsFile] = oldCms;
  });
  require.cache[poolFile] = { exports: { createPool: () => pool } };
  delete require.cache[cmsFile];
  const { createCmsStore } = require('../cms');
  const cms = createCmsStore('mock');

  for (const [locale, bool, material] of [['de', 'Nein', 'Kohlefaser'], ['en', 'No', 'Carbon fibre'], ['zh', '否', '碳纤维']]) {
    const result = await cms.publicProductTemplate(locale, 'bike');
    assert.equal(result.id, null);
    assert.deepEqual(result.masterSpecs.map(({ code, value }) => [code, value]), [['weight', '0'], ['street_legal', bool], ['frame_material', material]]);
    assert.deepEqual(result.performanceSpecs, [result.masterSpecs[0], result.masterSpecs[2]]);
    assert.deepEqual(result.performanceSlots, [result.masterSpecs[0], null, result.masterSpecs[2], null]);
  }
  assert.equal(await cms.publicProductTemplate('de', 'unpublished'), null);
  assert.equal(await cms.publicProductTemplate('de'), null);
  const draft = await cms.publicProductTemplate('de', 'bike', { draft: true, pageId: id, expectedRevision: 8 });
  assert.equal(draft.preview, 'draft');
  assert.deepEqual(draft.performanceSpecs.map(({ code }) => code), ['street_legal', 'weight', 'frame_material']);
  assert.equal(await cms.publicProductTemplate('de', 'bike', { draft: true, pageId: id, expectedRevision: 7 }), null);
});

const fields = [
  { code: 'rated_power_w', nameZh: '额定功率', nameEn: 'Rated Power', nameDe: 'Nennleistung', unit: 'W', level: 'product', templates: ['EBI'], enabled: true, shopVisible: true },
  { code: 'battery_capacity', nameZh: '电池容量', nameEn: 'Battery Capacity', nameDe: 'Batteriekapazität', unit: 'Wh', level: 'product', templates: ['EBI'], enabled: true, shopVisible: true },
  { code: 'internal_cost', nameZh: '内部成本', nameEn: 'Internal Cost', nameDe: 'Interne Kosten', unit: 'EUR', level: 'product', templates: ['EBI'], enabled: true, shopVisible: false },
  { code: 'part_only', nameZh: '配件字段', nameEn: 'Part Field', nameDe: 'Teil', unit: '', level: 'product', templates: ['PART'], enabled: true, shopVisible: true },
  { code: 'disabled_field', nameZh: '停用字段', nameEn: 'Disabled', nameDe: 'Deaktiviert', unit: '', level: 'product', templates: ['EBI'], enabled: false, shopVisible: true },
];

test('public product specs read only enabled shop-visible vehicle master fields', () => {
  const product = { productType: 'EBI', specs: { rated_power_w: 250, battery_capacity: '360', internal_cost: 99, part_only: 'ignored' } };
  assert.deepEqual(publicProductSpecifications(product, fields, 'zh'), [
    { code: 'rated_power_w', label: '额定功率', value: '250', unit: 'W' },
    { code: 'battery_capacity', label: '电池容量', value: '360', unit: 'Wh' },
  ]);
});

test('public product specs localize labels and allow selecting a subset', () => {
  const product = { productType: 'EBI', specs: { rated_power_w: 250, battery_capacity: 360 } };
  assert.deepEqual(publicProductSpecifications(product, fields, 'de', new Set(['battery_capacity'])), [
    { code: 'battery_capacity', label: 'Batteriekapazität', value: '360', unit: 'Wh' },
  ]);
});

test('missing values are omitted and real numeric zero is not fabricated or discarded', () => {
  const product = { productType: 'EBI', specs: { rated_power_w: 0, battery_capacity: '' } };
  assert.deepEqual(publicProductSpecifications(product, fields, 'en'), [
    { code: 'rated_power_w', label: 'Rated Power', value: '0', unit: 'W' },
  ]);
});

test('missing product data produces an empty parameter list', () => {
  assert.deepEqual(publicProductSpecifications(null, fields, 'en'), []);
  assert.deepEqual(publicProductSpecifications({ productType: 'EBI', specs: null }, fields, 'en'), []);
});


test('internal keys and structured values never leak into public specifications', () => {
  const extra = [
    { ...fields[0], code: '_internal', shopVisible: true },
    { ...fields[0], code: 'nested' },
    { ...fields[0], code: 'flag' },
  ];
  assert.deepEqual(publicProductSpecifications({ productType: 'EBI', specs: { _internal: 'private', nested: { note: 'private' }, flag: false } }, extra, 'en'), [
    { code: 'flag', label: 'Rated Power', value: 'false', unit: 'W' },
  ]);
});

test('enum options localize properly for de, en and zh', () => {
  const enumFields = [
    {
      code: 'brake_type',
      nameZh: '刹车类型',
      nameEn: 'Brake Type',
      nameDe: 'Bremsentyp',
      level: 'product',
      templates: ['EBI'],
      enabled: true,
      shopVisible: true,
      options: [
        { value: 'hydraulic_disc', labelZh: '油压碟刹', labelEn: 'Hydraulic Disc Brake', labelDe: 'Hydraulische Scheibenbremse' },
        { value: 'mechanical_disc', labelZh: '机械碟刹', labelEn: 'Mechanical Disc Brake', labelDe: 'Mechanische Scheibenbremse' }
      ]
    }
  ];
  const product = { productType: 'EBI', specs: { brake_type: 'hydraulic_disc' } };
  assert.equal(publicProductSpecifications(product, enumFields, 'de')[0].value, 'Hydraulische Scheibenbremse');
  assert.equal(publicProductSpecifications(product, enumFields, 'en')[0].value, 'Hydraulic Disc Brake');
  assert.equal(publicProductSpecifications(product, enumFields, 'zh')[0].value, '油压碟刹');
});

test('boolean field formats correctly per locale', () => {
  const boolFields = [
    { code: 'has_throttle', type: 'boolean', nameZh: '纯电油门', nameEn: 'Throttle', nameDe: 'Gasgriff', level: 'product', templates: ['EBI'], enabled: true, shopVisible: true }
  ];
  const productTrue = { productType: 'EBI', specs: { has_throttle: true } };
  const productFalse = { productType: 'EBI', specs: { has_throttle: false } };
  assert.equal(publicProductSpecifications(productTrue, boolFields, 'de')[0].value, 'Ja');
  assert.equal(publicProductSpecifications(productFalse, boolFields, 'de')[0].value, 'Nein');
  assert.equal(publicProductSpecifications(productTrue, boolFields, 'en')[0].value, 'Yes');
  assert.equal(publicProductSpecifications(productFalse, boolFields, 'en')[0].value, 'No');
  assert.equal(publicProductSpecifications(productTrue, boolFields, 'zh')[0].value, '是');
  assert.equal(publicProductSpecifications(productFalse, boolFields, 'zh')[0].value, '否');
});

test('duplicate units are stripped cleanly from numeric spec values', () => {
  const speedFields = [
    { code: 'max_speed', nameZh: '最高车速', nameEn: 'Max Speed', nameDe: 'Höchstgeschwindigkeit', unit: 'km/h', level: 'product', templates: ['EBI'], enabled: true, shopVisible: true }
  ];
  const product = { productType: 'EBI', specs: { max_speed: '25 km/h' } };
  const res = publicProductSpecifications(product, speedFields, 'en');
  assert.deepEqual(res, [
    { code: 'max_speed', label: 'Max Speed', value: '25', unit: 'km/h' }
  ]);
});

test('preserves custom ordered field codes sequence', () => {
  const orderedFields = [
    { code: 'b_field', nameZh: 'B', nameEn: 'B', nameDe: 'B', level: 'product', templates: ['EBI'], enabled: true, shopVisible: true },
    { code: 'a_field', nameZh: 'A', nameEn: 'A', nameDe: 'A', level: 'product', templates: ['EBI'], enabled: true, shopVisible: true },
  ];
  const product = { productType: 'EBI', specs: { a_field: '1', b_field: '2' } };
  const res = publicProductSpecifications(product, orderedFields, 'zh', ['a_field', 'b_field']);
  assert.equal(res[0].code, 'a_field');
  assert.equal(res[1].code, 'b_field');
});
