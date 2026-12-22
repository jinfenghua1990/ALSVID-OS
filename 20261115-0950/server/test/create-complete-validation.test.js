const { test } = require('node:test');
const assert = require('node:assert/strict');
const poolPath = require.resolve('../db-pool');
const storePath = require.resolve('../create-complete');

function setup(fitRowCount = 1) {
  const queries = [];
  const client = {
    release() {},
    async query(sql) {
      queries.push(sql);
      if (sql.startsWith('INSERT INTO fits')) return { rows: [], rowCount: fitRowCount };
      if (sql.startsWith('INSERT INTO products')) return { rows: [{ entity_uuid: '12345678-1234-7234-8234-123456789abc' }], rowCount: 1 };
      if (sql.startsWith('SELECT code,templates')) return { rows: [{ code: 'capacity', templates: ['BAT'] }] };
      if (sql.startsWith('SELECT level,options')) return { rows: [{ level: 'sku', skuGen: true, enabled: true, templates: ['BAT'], options: ['450'] }] };
      if (sql.startsWith('SELECT code FROM colors')) return { rows: [{ code: 'BLK' }] };
      return { rows: [], rowCount: 1 };
    },
  };
  require.cache[poolPath] = { id: poolPath, filename: poolPath, loaded: true, exports: { createPool: () => ({ connect: async () => client, end: async () => {} }) } };
  delete require.cache[storePath];
  return { store: require('../create-complete').createCompleteProductStore('unused'), queries };
}

test('complete product rejects missing required field and rolls back', async () => {
  const { store, queries } = setup();
  await assert.rejects(store.create({ productType: 'BAT', specs: {} }, []), /请填写产品必填参数/);
  assert(queries.includes('ROLLBACK'));
  assert(!queries.some(sql => sql.startsWith('INSERT INTO products')));
});

test('complete product rejects invalid SKU and rolls back', async () => {
  const { store, queries } = setup();
  await assert.rejects(store.create({ productType: 'BAT', specs: { capacity: 0 }, skus: [{ spec: '500', color: 'BLK' }] }, []), /SKU 规格或颜色编码无效/);
  assert(queries.includes('ROLLBACK'));
  assert(!queries.some(sql => sql.startsWith('INSERT INTO skus')));
});

test('complete product saves valid fields and SKU in one transaction', async () => {
  const { store, queries } = setup();
  const product = { id: 'product', kind: 'part', ownership: 'UN', productType: 'BAT', specs: { capacity: 0 }, skus: [{ spec: '450', color: 'BLK' }] };
  assert.deepEqual(await store.create(product, []), { id: 'product' });
  assert(queries.some(sql => sql.startsWith('INSERT INTO skus')));
  assert(queries.includes('COMMIT'));
  assert(!queries.includes('ROLLBACK'));
});


test('complete product rejects a vehicle UUID that does not match its legacy ID', async () => {
  const { store, queries } = setup(0);
  const product = { id: 'part', kind: 'part', productType: 'BAT', specs: { capacity: 1 }, fitments: [{ vehicleId: 'vehicle', vehicleUuid: '12345678-1234-7234-8234-123456789abc' }] };
  await assert.rejects(store.create(product, []), /编号不匹配/);
  assert(queries.includes('ROLLBACK'));
  assert(!queries.includes('COMMIT'));
});

test('complete product accepts an older draft with only the vehicle ID', async () => {
  const { store, queries } = setup();
  const product = { id: 'part', kind: 'part', productType: 'BAT', specs: { capacity: 1 }, fitments: [{ vehicleId: 'vehicle' }] };
  await store.create(product, []);
  assert(queries.some(sql => sql.startsWith('INSERT INTO fits')));
  assert(queries.includes('COMMIT'));
});
