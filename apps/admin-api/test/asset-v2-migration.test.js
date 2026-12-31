'use strict';
// UNIT_TEST_NO_DATABASE
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isUuidv7 } = require('../uuidv7');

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
    exports: { createPool: () => fakePool, createLazyPool: () => ({ getPool: () => fakePool, setPool() {} }) },
  };
  return Promise.resolve()
    .then(() => fn(calls))
    .finally(() => {
      if (prevDbPool) require.cache[dbPoolPath] = prevDbPool;
      else delete require.cache[dbPoolPath];
    });
}

test('storefront-listings accepts backfilled UUIDv4 listing IDs while rejecting malformed IDs', async () => {
  const uuidV4Id = 'd98ef4dd-122d-4ab5-b5a7-980b57171cdb';
  assert.equal(isUuidv7(uuidV4Id), false);

  const listingPath = require.resolve('../storefront-listings');
  delete require.cache[listingPath];
  await withMockedPool(async (sql) => {
    if (sql.includes('FROM storefront_listing_versions')) return { rows: [{ revision: 1, title: 'A1' }] };
    if (sql.includes('FROM storefront_listings')) return { rows: [{ id: uuidV4Id, productId: 'p-1', revision: 1, status: 'draft' }] };
    return { rows: [], rowCount: 0 };
  }, async (calls) => {
    const { createStorefrontListingStore } = require('../storefront-listings');
    const store = createStorefrontListingStore('postgres://unit-test');
    const versions = await store.history(uuidV4Id);
    assert.equal(versions.length, 1);
    assert.ok(calls.some(c => c.params.includes(uuidV4Id)));

    await assert.rejects(store.history('not-a-uuid'), err => err.statusCode === 400);
    await assert.rejects(
      store.update('not-a-uuid', { revision: 1, document: {} }),
      err => err.statusCode === 400
    );
    await assert.rejects(
      store.unpublish('not-a-uuid', { revision: 1 }),
      err => err.statusCode === 400
    );
    await assert.rejects(
      store.updatePrice('not-a-uuid', { price: 100 }),
      err => err.statusCode === 400
    );
  });
  delete require.cache[listingPath];
});

test('asset-library normal vehicle productIndex, auto subfolders, vehicle upload paths, and syncVehicleFolders work cleanly', async () => {
  const assetLibPath = require.resolve('../asset-library');
  delete require.cache[assetLibPath];
  await withMockedPool(async (sql, params) => {
    if (sql.includes('FROM products p')) {
      return {
        rows: [
          { id: 'v-a1', name: 'ALSVID A1 E-Bike折叠电动自行车', model: 'A1', kind: 'vehicle', status: '启用' },
          { id: 'v-a1u', name: 'ALSVID A1 Ultra折叠电动自行车', model: 'A1', kind: 'vehicle', status: '启用' },
          { id: 'v-x2', name: 'ALSVID X2 折叠城市车', model: 'X2', kind: 'vehicle', status: '启用' },
        ],
      };
    }
    if (sql.includes('FROM media_assets GROUP BY category')) {
      return { rows: [{ category: 'product', total: 6 }, { category: 'page', total: 8 }] };
    }
    if (sql.includes('FROM media_assets GROUP BY kind')) {
      return { rows: [{ kind: 'image', total: 14 }] };
    }
    if (sql.includes('WITH vehicles AS')) {
      return {
        rows: [
          { productId: 'v-a1', folder: 'A1/主图', assetKind: 'image', total: 4 },
          { productId: 'v-a1', folder: 'A1/透明底图', assetKind: 'image', total: 2 },
          { productId: 'v-a1', folder: 'A1/工厂实拍', assetKind: 'image', total: 1 },
          { productId: 'v-a1u', folder: 'A1 Ultra/场景图', assetKind: 'image', total: 3 },
        ],
      };
    }
    if (sql.includes('GROUP BY 1')) {
      return {
        rows: [
          { label: '主图', total: 4 },
          { label: '透明底图', total: 2 },
          { label: '场景图', total: 3 },
        ],
      };
    }
    if (sql.includes('AS "allTotal"')) {
      return { rows: [{ allTotal: 17, unclassified: 1, shared: 1, brand: 8, cert: 3 }] };
    }
    if (sql.includes('LEFT JOIN asset_links l ON l.asset_id=a.id')) {
      return {
        rows: [
          { id: 'a-1', folder: '原始素材/主图', category: 'product', kind: 'image', label: 'A1主图', productIds: ['v-a1'] },
          { id: 'a-2', folder: 'A1 Ultra/场景图', category: 'product', kind: 'image', label: '已归档', productIds: ['v-a1u'] },
          { id: 'a-3', folder: '原始素材/详情页', category: 'product', kind: 'image', label: '多车共用', productIds: ['v-a1', 'v-a1u'] },
          { id: 'a-4', folder: '通用素材/零部件', category: 'product', kind: 'image', label: '通用件', productIds: ['v-a1'] },
        ],
      };
    }
    if (sql.includes('SELECT id::text AS id,object_key')) {
      return { rows: [] };
    }
    if (sql.includes('INSERT INTO media_assets')) {
      return { rows: [{ id: '01950000-0000-7000-8000-000000000001', folder: params[7], category: params[6], label: params[9] }] };
    }
    if (sql.includes('COUNT(*)::int AS total')) {
      return { rows: [{ total: 0 }] };
    }
    return { rows: [], rowCount: 0 };
  }, async (calls) => {
    const {
      createAssetLibraryStore,
      deriveVehicleFolderCandidate,
      buildVehicleFolderMap,
    } = require('../asset-library');

    assert.equal(deriveVehicleFolderCandidate({ model: 'A1', name: 'ALSVID A1 E-Bike折叠电动自行车' }), 'A1');
    assert.equal(deriveVehicleFolderCandidate({ model: 'A1', name: 'ALSVID A1 Ultra折叠电动自行车' }), 'A1 Ultra');
    assert.equal(deriveVehicleFolderCandidate({ model: 'L1', name: 'ALSVID L1 20寸碳纤维折叠电动自行车' }), 'L1');
    assert.equal(deriveVehicleFolderCandidate({ model: 'L1', name: 'ALSVID L1 PRO 20寸碳纤维折叠电动自行车' }), 'L1 PRO');
    const dupMap = buildVehicleFolderMap([
      { id: '1', model: 'C1', name: '城市探索 C1' },
      { id: '2', model: 'C1', name: '山地探索 C1' },
    ]);
    assert.notEqual(dupMap.get('1'), dupMap.get('2'));

    const storagePut = [];
    const store = createAssetLibraryStore('postgres://unit-test', {
      async put(entry) { storagePut.push(entry); },
      async head(key) { return { size: 4 }; },
      async remove() {},
    });

    const index = await store.productIndex();
    assert.equal(index.total, 17);
    assert.equal(index.brand, 8);
    assert.equal(index.cert, 3);
    assert.equal(index.products.length, 3);

    const a1 = index.products.find(p => p.id === 'v-a1');
    const a1u = index.products.find(p => p.id === 'v-a1u');
    const x2 = index.products.find(p => p.id === 'v-x2');
    assert.equal(a1.folderRoot, 'A1');
    assert.equal(a1u.folderRoot, 'A1 Ultra');
    assert.equal(x2.folderRoot, 'X2');
    assert.equal(x2.total, 0);
    assert.ok(x2.subfolders.some(s => s.path === 'X2/主图' && s.total === 0));
    assert.ok(a1.subfolders.some(s => s.path === 'A1/主图' && s.total === 4));
    assert.ok(a1.subfolders.some(s => s.path === 'A1/工厂实拍' && s.total === 1));

    const productSqlCall = calls.find(c => c.sql.includes('FROM products p'));
    assert.ok(productSqlCall.sql.includes("p.kind='vehicle' AND p.deleted_at IS NULL AND p.status='启用'"), 'product index queries only active non-deleted vehicles');
    assert.equal(productSqlCall.sql.includes('OR l.id IS NOT NULL'), false, 'product index excludes spare parts');

    await store.list({ productId: 'v-a1', assetView: 'original' });
    const listCall = calls.find(c => c.sql.includes('FROM media_assets') && c.params.includes('v-a1'));
    assert.ok(listCall && listCall.params.includes('A1'), 'product filter matches A1 folder prefix cleanly');
    assert.ok(listCall.sql.includes("NOT (folder='首页装修'"), 'original view retains product vehicle folders');

    await store.list({ scope: 'cert' });
    await store.list({ scope: 'brand' });
    assert.ok(calls.some(c => c.sql.includes("LIKE '资质证书%'")), 'cert scope filters 资质证书 folders');
    assert.ok(calls.some(c => c.sql.includes("LIKE '品牌资产%'")), 'brand scope filters 品牌资产 folders');

    const uploaded = await store.upload({
      contentType: 'image/png',
      fileName: 'a1u-hero.png',
      meta: { category: 'product', usage: 'hero', productId: 'v-a1u', visibility: 'public', status: 'published' },
      body: Buffer.from([1, 2, 3, 4]),
    });
    assert.equal(uploaded.asset.folder, 'A1 Ultra/主图');

    const syncRes = await store.syncVehicleFolders();
    assert.equal(syncRes.normalizedAssets, 1);
    assert.equal(syncRes.skippedMultiVehicle, 1);
    assert.equal(syncRes.items[0].before, '原始素材/主图');
    assert.equal(syncRes.items[0].after, 'A1/主图');
    assert.equal(storagePut.length, 1);
  });
  delete require.cache[assetLibPath];
});

test('asset-library concurrent upload 23505 fallback retains folder when merging reused asset', async () => {
  const assetLibPath = require.resolve('../asset-library');
  delete require.cache[assetLibPath];
  let checksumLookups = 0;
  const racedAsset = {
    id: '01950000-0000-7000-8000-000000000099',
    objectKey: 'media/raced',
    checksum: 'abc',
    fileName: 'a1-hero.png',
    contentType: 'image/png',
    kind: 'image',
    category: 'product',
    folder: '',
    sizeBytes: 4,
    label: '',
    createdBy: 'admin',
    tags: [],
    langs: [],
    markets: [],
    visibility: 'public',
    status: 'published',
  };
  await withMockedPool(async (sql, params) => {
    if (sql.includes('FROM products p')) {
      return { rows: [{ id: 'v-a1', name: 'ALSVID A1', model: 'A1', kind: 'vehicle', status: '启用' }] };
    }
    if (sql.includes('WHERE checksum=$1')) {
      checksumLookups += 1;
      return { rows: checksumLookups === 1 ? [] : [racedAsset] };
    }
    if (sql.startsWith('INSERT INTO media_assets')) {
      throw Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' });
    }
    if (sql.startsWith('UPDATE media_assets SET label=$2,folder=$3')) {
      return { rows: [{ ...racedAsset, label: params[1], folder: params[2], tags: params[3], langs: params[4], markets: params[5] }] };
    }
    return { rows: [], rowCount: 0 };
  }, async (calls) => {
    const { createAssetLibraryStore } = require('../asset-library');
    const removed = [];
    const store = createAssetLibraryStore('postgres://unit-test', {
      async put() {},
      async head() { return { size: 4 }; },
      async remove(key) { removed.push(key); },
    });
    const res = await store.upload({
      contentType: 'image/png',
      fileName: 'a1-hero.png',
      meta: { category: 'product', usage: 'hero', productId: 'v-a1', label: '主图', tags: ['hero'], langs: ['de'], markets: ['DE'] },
      body: Buffer.from([1, 2, 3, 4]),
    });
    assert.equal(res.reused, true);
    assert.equal(res.asset.folder, 'A1/主图');
    assert.equal(removed.length, 1);
    const updateCall = calls.find(c => c.sql.startsWith('UPDATE media_assets SET label=$2,folder=$3'));
    assert.ok(updateCall);
    assert.equal(updateCall.params[2], 'A1/主图');
  });
  delete require.cache[assetLibPath];
});
