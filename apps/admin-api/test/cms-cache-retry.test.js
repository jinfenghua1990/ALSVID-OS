'use strict';
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { test } = require('node:test');
const fastify = require('fastify');
const { registerCmsRoutes } = require('../cms');

test('CMS cache retry is admin-only, retries all CMS tags, and does not access published records', async t => {
  const calls = [];
  const upstream = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const { tags } = JSON.parse(Buffer.concat(chunks));
    calls.push({ method: req.method, path: req.url, tags });
    res.setHeader('Content-Type', 'application/json');
    if (calls.length === 1) {
      res.writeHead(503).end(JSON.stringify({ error: 'fixture unavailable' }));
    } else {
      res.end(JSON.stringify({ revalidated: true, tags }));
    }
  });
  await new Promise((resolve, reject) => upstream.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => upstream.close(resolve)));
  const env = process.env;
  const originalOrigin = env.ALSVID_STOREFRONT_ORIGIN;
  const originalToken = env.ALSVID_REVALIDATE_TOKEN;
  env.ALSVID_STOREFRONT_ORIGIN = `http://127.0.0.1:${upstream.address().port}`;
  env.ALSVID_REVALIDATE_TOKEN = 'fixture-cache-retry-token';
  t.after(() => {
    if (originalOrigin === undefined) delete env.ALSVID_STOREFRONT_ORIGIN;
    else env.ALSVID_STOREFRONT_ORIGIN = originalOrigin;
    if (originalToken === undefined) delete env.ALSVID_REVALIDATE_TOKEN;
    else env.ALSVID_REVALIDATE_TOKEN = originalToken;
  });

  const app = fastify();
  t.after(() => app.close());
  app.addHook('onRequest', async req => { req.user = { role: req.headers['x-fixture-role'] }; });
  const cms = new Proxy({}, { get: () => assert.fail('Cache recovery must not access CMS data') });
  registerCmsRoutes(app, cms);
  const request = role => app.inject({ method: 'POST', url: '/api/cms/storefront-revalidate', headers: { 'x-fixture-role': role }, payload: { tags: ['ignored'] } });

  assert.equal((await request('viewer')).statusCode, 403);
  assert.equal(calls.length, 0);
  const failed = await request('admin');
  assert.equal(failed.headers['cache-control'], 'no-store');
  assert.equal(failed.json().ok, false);
  assert.equal(failed.json().status, 503);
  const success = (await request('admin')).json();
  const tags = ['storefront-cms', 'storefront-products', 'storefront-layout'];
  assert.equal(success.ok, true);
  assert.equal(success.pageVerified, false);
  assert.deepEqual(success.tags, tags);
  assert.deepEqual(calls, Array(2).fill({ method: 'POST', path: '/api/revalidate', tags }));
});
