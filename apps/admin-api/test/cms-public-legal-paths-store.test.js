'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

// UNIT_TEST_NO_DATABASE: createCmsStore receives a fake pool; no network or database is used.
process.env.ALSVID_TEST_MODE = '1';
process.env.TEST_DATABASE_URL = 'postgres://test:pass@ep-isolated-branch.neon.tech/testdb';

const dbPool = require('../db-pool');
const queries = [];
dbPool.createPool = () => ({
  query: async (sql, values) => {
    queries.push({ sql, values });
    return { rows: [{ path: '/legal/privacy' }, { path: '/legal/terms' }] };
  },
  end: async () => {},
});
const { createCmsStore } = require('../cms');

test('public legal paths query only published legal pages for the requested locale', async () => {
  const cms = createCmsStore(process.env.TEST_DATABASE_URL);
  assert.deepEqual(await cms.publicLegalPaths('de'), ['/legal/privacy', '/legal/terms']);
  assert.equal(queries.length, 1);
  assert.deepEqual(queries[0].values, ['de']);
  assert.match(queries[0].sql, /page_type='custom'/);
  assert.match(queries[0].sql, /locale=\$1/);
  assert.match(queries[0].sql, /status='active'/);
  assert.match(queries[0].sql, /published IS NOT NULL/);
  assert.match(queries[0].sql, /path LIKE '\/legal\/%'/);
  await cms.close();
});

test('public legal paths reject unsupported locales before querying', async () => {
  const cms = createCmsStore(process.env.TEST_DATABASE_URL);
  const queryCount = queries.length;
  await assert.rejects(cms.publicLegalPaths('fr'), { statusCode: 400, message: '语言无效' });
  assert.equal(queries.length, queryCount);
  await cms.close();
});
