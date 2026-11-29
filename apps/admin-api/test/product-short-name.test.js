'use strict';
// UNIT_TEST_NO_DATABASE
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  MAX_SHORT_NAME_LENGTH,
  normalizeProductShortName,
  assertProductShortName,
  explicitShortName,
  deriveVehicleShortName,
  productDisplayName,
  withProductShortName,
  assertVehicleShortNameUnique,
} = require('../product-short-name');

function withMockedPool(queryImpl, fn) {
  const dbPoolPath = require.resolve('../db-pool');
  const prevDbPool = require.cache[dbPoolPath];
  const calls = [];
  const fakeClient = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      return queryImpl(sql, params);
    },
    release() {},
  };
  const fakePool = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      return queryImpl(sql, params);
    },
    async connect() {
      return fakeClient;
    },
  };
  require.cache[dbPoolPath] = {
    id: dbPoolPath,
    filename: dbPoolPath,
    loaded: true,
    exports: { createPool: () => fakePool },
  };
  return Promise.resolve()
    .then(() => fn(calls))
    .finally(() => {
      if (prevDbPool) require.cache[dbPoolPath] = prevDbPool;
      else delete require.cache[dbPoolPath];
    });
}

test('product-short-name normalizes, validates, and derives concise names cleanly', () => {
  assert.equal(MAX_SHORT_NAME_LENGTH, 32);
  assert.equal(normalizeProductShortName('  A1 Ultra  '), 'A1 Ultra');
  assert.equal(assertProductShortName(''), '');
  assert.equal(assertProductShortName('  L1 PRO  '), 'L1 PRO');
  assert.throws(() => assertProductShortName('A1/主图'), /^Error: 车型简写/);
  assert.throws(() => assertProductShortName('A'.repeat(MAX_SHORT_NAME_LENGTH + 1)), /^Error: 车型简写/);

  assert.equal(explicitShortName({ shortName: ' A1 Ultra ', specs: { _shortName: 'Old' } }), 'A1 Ultra');
  assert.equal(explicitShortName({ specs: { _shortName: 'L1 Max' } }), 'L1 Max');
  assert.equal(deriveVehicleShortName({ name: 'ALSVID 20寸城市轻便电助力自行车', model: 'A1', specs: { _shortName: 'A1 City' } }), 'A1 City');
  assert.equal(deriveVehicleShortName({ name: 'ALSVID A1 Ultra折叠电动自行车', model: 'A1' }), 'A1 Ultra');

  assert.equal(
    productDisplayName({ kind: 'vehicle', name: 'ALSVID 超长中文整车全称 500W', model: 'X9', specs: { _shortName: 'X9 Pro' } }),
    'X9 Pro'
  );
  assert.equal(
    productDisplayName({ kind: 'part', name: '前碟刹片组 160mm', specs: { _shortName: 'SHOULD_IGNORE' } }),
    '前碟刹片组 160mm'
  );

  const enrichedVehicle = withProductShortName({ kind: 'vehicle', id: 'v-1', model: 'A1', name: 'ALSVID A1 折叠电动自行车', specs: { _shortName: 'A1 Lite' } });
  assert.equal(enrichedVehicle.shortName, 'A1 Lite');
  assert.equal(enrichedVehicle.displayName, 'A1 Lite');

  const enrichedPart = withProductShortName({ kind: 'part', id: 'p-1', model: 'BRK', name: '机械碟刹总成' });
  assert.equal(enrichedPart.shortName, '');
  assert.equal(enrichedPart.displayName, '机械碟刹总成');
});

test('assertVehicleShortNameUnique rejects case-insensitive duplicates and ignores blank values', async () => {
  const calls = [];
  const db = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (params[0] === 'A1 Ultra') {
        return { rows: [{ id: 'v-existing', name: 'ALSVID A1 Ultra 折叠车' }] };
      }
      return { rows: [] };
    },
  };

  assert.equal(await assertVehicleShortNameUnique(db, '', 'v-1'), undefined);
  assert.equal(calls.length, 0);

  await assertVehicleShortNameUnique(db, 'L1 PRO', 'v-1');
  assert.equal(calls.length, 1);

  await assert.rejects(
    assertVehicleShortNameUnique(db, 'A1 Ultra', 'v-new'),
    err => err.statusCode === 400 && /车型简写「A1 Ultra」已被整车/.test(err.message)
  );
});

test('asset-library prioritizes specs._shortName as vehicle folderRoot and upload directory', async () => {
  const assetLibPath = require.resolve('../asset-library');
  delete require.cache[assetLibPath];
  await withMockedPool(async (sql, params) => {
    if (sql.includes('FROM products p')) {
      return {
        rows: [
          {
            id: 'v-custom',
            name: 'ALSVID 城市折叠电助力超长整车中文名称',
            model: 'A2',
            kind: 'vehicle',
            status: '启用',
            specs: { _shortName: 'A2 Mini' },
          },
        ],
      };
    }
    if (sql.includes('FROM media_assets GROUP BY category') || sql.includes('FROM media_assets GROUP BY kind')) {
      return { rows: [] };
    }
    if (sql.includes('WITH vehicles AS') || sql.includes('GROUP BY 1') || sql.includes('LEFT JOIN asset_links')) {
      return { rows: [] };
    }
    if (sql.includes('AS "allTotal"')) {
      return { rows: [{ allTotal: 0, unclassified: 0, shared: 0, brand: 0, cert: 0 }] };
    }
    if (sql.includes('SELECT id::text AS id,object_key')) {
      return { rows: [] };
    }
    if (sql.includes('INSERT INTO media_assets')) {
      return { rows: [{ id: '01950000-0000-7000-8000-000000000099', folder: params[7], category: params[6], label: params[9] }] };
    }
    return { rows: [], rowCount: 0 };
  }, async () => {
    const { createAssetLibraryStore } = require('../asset-library');
    const store = createAssetLibraryStore('postgres://unit-test', {
      async put() {},
      async head() { return { size: 4 }; },
      async remove() {},
    });

    const index = await store.productIndex();
    assert.equal(index.products.length, 1);
    assert.equal(index.products[0].shortName, 'A2 Mini');
    assert.equal(index.products[0].folderRoot, 'A2 Mini');
    assert.ok(index.products[0].subfolders.some(s => s.path === 'A2 Mini/主图'));

    const uploaded = await store.upload({
      contentType: 'image/png',
      fileName: 'hero.png',
      meta: { category: 'product', usage: 'hero', productId: 'v-custom', visibility: 'public', status: 'published' },
      body: Buffer.from([1, 2, 3, 4]),
    });
    assert.equal(uploaded.asset.folder, 'A2 Mini/主图');
  });
  delete require.cache[assetLibPath];
});

test('sales-orders live lookup resolves vehicle product_name through productDisplayName helper', () => {
  const { normalizeSalesOrderRow } = (() => {
    const mod = require('../sales-orders');
    return mod;
  })();
  if (typeof normalizeSalesOrderRow === 'function') {
    const row = normalizeSalesOrderRow({
      id: 'so-1',
      sku_code: 'A1-EBI-STD-BLK',
      product_name: 'ALSVID 很长很长的旧订单名称',
      live_product_kind: 'vehicle',
      live_product_name: 'ALSVID 超长中文整车全称',
      live_product_model: 'A1',
      live_product_specs: { _shortName: 'A1' },
    });
    assert.equal(row.product_name, 'A1');
    assert.equal('live_product_specs' in row, false);
  }
});
