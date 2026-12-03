'use strict';
// Run only with an explicit isolated TEST_DATABASE_URL. No business tables are read or written.
const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.ALSVID_TEST_MODE = '1';
process.env.ALSVID_DATABASE_TARGET = 'cx23';
process.env.ALSVID_DATABASE_POOL_MAX = '2';
const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('An explicitly isolated TEST_DATABASE_URL is required');
const { createPool } = require('../db-pool');

test('CX23 shared pool bounds concurrent clients on an isolated cloud database', async () => {
  const a = createPool(url, { max: 8 });
  const b = createPool(url, { max: 8 });
  let first, second, third;
  try {
    first = await a.connect();
    second = await b.connect();
    let acquired = false;
    const waiting = b.connect().then(client => { acquired = true; return client; });
    await new Promise(resolve => setTimeout(resolve, 100));
    const waited = !acquired;
    first.release();
    first = null;
    third = await waiting;
    assert.equal(waited, true, 'third client must wait for the shared limit');
    const result = await third.query('SELECT 1 AS value');
    assert.equal(result.rows[0].value, 1);
    third.release();
    third = null;
    second.release();
    second = null;
    await a.end();
    const next = await b.query('SELECT 1 AS value');
    assert.equal(next.rows[0].value, 1);
  } finally {
    if (first) first.release();
    if (second) second.release();
    if (third) third.release();
    await a.end();
    await b.end();
  }
});
