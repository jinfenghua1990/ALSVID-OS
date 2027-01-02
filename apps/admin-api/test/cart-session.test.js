'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Fastify = require('fastify');
const { registerStorefrontCartRoutes } = require('../storefront-cart');

test('a stale cart cannot read or overwrite the next owner’s cart at the same revision', async t => {
  const app = Fastify();
  t.after(() => app.close());
  app.addHook('onRequest', async req => { req.user = { id:'current', role:'owner' }; });
  let calls = 0;
  const serve = async user => {
    assert.equal(user.id, 'current');
    calls++;
    return { items: [], revision: 2 };
  };
  registerStorefrontCartRoutes(app, { get:serve, save:serve });
  const url = '/api/portal/storefront/cart';
  const put = expectedAccountId => app.inject({ method:'PUT', url, payload:{expectedAccountId, revision:1, items:[]} });
  for (const reply of [await app.inject(url+'?expectedAccountId=previous'), await put('previous'), await put(null)]) {
    assert.equal(reply.statusCode, 409);
    assert.equal(reply.headers['cache-control'], 'no-store');
  }
  assert.equal(calls, 0);
  assert.equal((await app.inject(url+'?expectedAccountId=current')).statusCode, 200);
  assert.equal((await put('current')).statusCode, 200);
  assert.equal((await put(undefined)).statusCode, 200);
  assert.equal(calls, 3);
});
