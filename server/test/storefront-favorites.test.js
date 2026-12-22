const { test } = require('node:test');
const assert = require('node:assert/strict');
const Fastify = require('fastify');
const { apiAccessHook } = require('../access-policy');
const { registerStorefrontFavoriteRoutes } = require('../storefront-favorites');

test('saved product routes are owner-only and delegate to the account-scoped store', async (t) => {
  const calls = [];
  const app = Fastify();
  app.addHook('onRequest', apiAccessHook({ user: async (role) => role ? { role, id: `user-${role}` } : null }, (req) => req.headers['test-role']));
  registerStorefrontFavoriteRoutes(app, {
    async list(user, locale) { calls.push(['list', user.id, locale]); return []; },
    async add(user, productId) { calls.push(['add', user.id, productId]); return { productId, saved: true }; },
    async remove(user, productId) { calls.push(['remove', user.id, productId]); return { productId, saved: false }; },
  });
  t.after(() => app.close());

  const routes = [
    { method: 'GET', url: '/api/portal/storefront/favorites?locale=en' },
    { method: 'POST', url: '/api/portal/storefront/favorites', payload: { productId: 'bike-1' } },
    { method: 'DELETE', url: '/api/portal/storefront/favorites/bike-1' },
  ];
  for (const route of routes) {
    for (const role of [null, 'admin', 'dealer', 'viewer']) {
      const response = await app.inject({ ...route, headers: role ? { 'test-role': role } : {} });
      assert.notEqual(response.statusCode, 200, `${route.method} must reject ${role || 'anonymous'} access`);
    }
    const response = await app.inject({ ...route, headers: { 'test-role': 'owner' } });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers['cache-control'], 'no-store');
  }
  assert.deepEqual(calls, [
    ['list', 'user-owner', 'en'],
    ['add', 'user-owner', 'bike-1'],
    ['remove', 'user-owner', 'bike-1'],
  ]);
});
