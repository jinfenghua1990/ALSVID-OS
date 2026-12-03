'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { revalidateStorefront, revalidateConfigured } = require('../storefront-revalidate');

test('cache refresh rejects partial confirmation, invalid tags and redirects; never verifies page', async () => {
  const previous = { origin: process.env.ALSVID_STOREFRONT_ORIGIN, token: process.env.ALSVID_REVALIDATE_TOKEN, fetch: global.fetch };
  try {
    process.env.ALSVID_STOREFRONT_ORIGIN = 'http://storefront:8091';
    process.env.ALSVID_REVALIDATE_TOKEN = 'test';
    assert.equal(revalidateConfigured(), false);
    let calls = 0;
    global.fetch = async () => { calls++; throw Error('unexpected'); };
    assert.equal((await revalidateStorefront()).skipped, true);
    process.env.ALSVID_REVALIDATE_TOKEN = 'test-token-123456789';
    assert.equal((await revalidateStorefront(['unknown'])).ok, false);
    assert.equal(calls, 0);
    const tags = ['storefront-layout', 'storefront-cms'];
    global.fetch = async (url, options) => {
      assert.equal(url, 'http://storefront:8091/api/revalidate');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers['x-alsvid-revalidate-token'], 'test-token-123456789');
      return new Response(JSON.stringify({ revalidated: true, tags: ['storefront-layout'] }));
    };
    assert.equal((await revalidateStorefront(tags)).ok, false);
    global.fetch = async () => new Response(JSON.stringify({ revalidated: true, tags }));
    const result = await revalidateStorefront([...tags, tags[0]]);
    assert.equal(result.ok, true);
    assert.deepEqual(result.tags, tags);
    assert.equal(result.pageVerified, false);
    global.fetch = async () => { throw Error('redirect or unavailable'); };
    assert.equal((await revalidateStorefront(tags)).ok, false);
    global.fetch = async () => new Response('private upstream data', { status: 500 });
    assert.equal((await revalidateStorefront(tags)).reason, '前台返回 500');
  } finally {
    for (const [key, value] of [['ALSVID_STOREFRONT_ORIGIN', previous.origin], ['ALSVID_REVALIDATE_TOKEN', previous.token]]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    global.fetch = previous.fetch;
  }
});
