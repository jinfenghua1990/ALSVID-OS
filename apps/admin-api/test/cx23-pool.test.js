'use strict';
// UNIT_TEST_NO_DATABASE: exercises shared pool lifecycle with a fake pg pool.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const pg = require('pg');
const originalPool = pg.Pool;
let instances = [];
class FakePool {
  constructor(options) { this.options = options; this.ended = 0; instances.push(this); }
  on() {}
  async connect() { return { query: async () => ({ rows: [] }), release() {} }; }
  async query() { return { rows: [] }; }
  async end() { this.ended++; }
}
pg.Pool = FakePool;
const { createPool } = require('../db-pool');
pg.Pool = originalPool;

test('CX23 stores share a bounded pool until the final store closes', async () => {
  const names = ['ALSVID_DATABASE_TARGET', 'ALSVID_DATABASE_HOST', 'ALSVID_DATABASE_NAME', 'ALSVID_DATABASE_USER', 'ALSVID_DATABASE_POOL_MAX', 'ALSVID_TEST_MODE', 'TEST_DATABASE_URL'];
  const previous = Object.fromEntries(names.map(k => [k, process.env[k]]));
  try {
    Object.assign(process.env, { ALSVID_DATABASE_TARGET: 'cx23', ALSVID_DATABASE_HOST: 'postgres', ALSVID_DATABASE_NAME: 'alsvid', ALSVID_DATABASE_USER: 'alsvid_app', ALSVID_DATABASE_POOL_MAX: '15' });
    delete process.env.ALSVID_TEST_MODE;
    const url = 'postgresql://alsvid_app:p@postgres/alsvid';
    const a = createPool(url, { max: 2 });
    const b = createPool(url, { max: 8 });
    assert.equal(instances.length, 1);
    assert.equal(instances[0].options.max, 15);
    await a.query('SELECT 1');
    const client = await b.connect();
    await client.query('BEGIN');
    client.release();
    await a.end();
    await a.end();
    await assert.rejects(a.query('SELECT 1'), /handle is closed/);
    await b.query('SELECT 1');
    assert.equal(instances[0].ended, 0);
    await b.end();
    assert.equal(instances[0].ended, 1);
    process.env.ALSVID_TEST_MODE = '1';
    process.env.TEST_DATABASE_URL = 'postgresql://u:p@ep-isolated.example.neon.tech/test';
    assert.throws(() => createPool(url), /refusing database fallback/);
    const c = createPool(process.env.TEST_DATABASE_URL, { max: 2 });
    const d = createPool(process.env.TEST_DATABASE_URL, { max: 8 });
    assert.equal(instances.length, 2);
    assert.equal(instances[1].options.max, 15);
    await c.end();
    await d.end();
    assert.equal(instances[1].ended, 1);
  } finally {
    for (const key of names) previous[key] === undefined ? delete process.env[key] : process.env[key] = previous[key];
  }
});
