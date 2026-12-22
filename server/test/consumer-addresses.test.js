const { test } = require('node:test');
const assert = require('node:assert/strict');
const Fastify = require('fastify');
const { apiAccessHook } = require('../access-policy');
const { registerStorefrontAddressRoutes, validateAddress } = require('../storefront-addresses');

const address = {
  label: 'Home', recipientName: 'Rider', company: '', vatId: '', phone: '', countryCode: 'de',
  postalCode: '10115', region: 'Berlin', city: 'Berlin', addressLine1: 'Example Street 1',
  addressLine2: '', addressType: 'both', isDefault: true,
};

test('consumer addresses normalize fields and reject invalid ownership-sensitive input', () => {
  assert.equal(validateAddress(address).countryCode, 'DE');
  assert.equal(validateAddress(address).addressType, 'both');
  for (const invalid of [
    { ...address, countryCode: 'DEU' },
    { ...address, countryCode: '1/' },
    { ...address, city: '  ' },
    { ...address, addressType: 'warehouse' },
    { ...address, isDefault: 'yes' },
  ]) assert.throws(() => validateAddress(invalid));
});

test('consumer address routes are private, owner-only and no-store', async (t) => {
  const calls = [];
  const app = Fastify();
  app.addHook('onRequest', apiAccessHook({ user: async role => role ? { role, id: `user-${role}` } : null }, req => req.headers['test-role']));
  registerStorefrontAddressRoutes(app, {
    async list(user) { calls.push(['list', user.id]); return []; },
    async create(user, input) { calls.push(['create', user.id, input.city]); return { id: 'new-address' }; },
    async update(user, id) { calls.push(['update', user.id, id]); return { id }; },
    async remove(user, id) { calls.push(['remove', user.id, id]); return { id, deleted: true }; },
  });
  t.after(() => app.close());
  const id = '018e6e58-3921-789a-bcde-1234567890ab';
  const routes = [
    { method: 'GET', url: '/api/portal/consumer/addresses' },
    { method: 'POST', url: '/api/portal/consumer/addresses', payload: address, expected: 201 },
    { method: 'PUT', url: `/api/portal/consumer/addresses/${id}`, payload: address },
    { method: 'DELETE', url: `/api/portal/consumer/addresses/${id}` },
  ];
  for (const route of routes) {
    for (const role of [null, 'admin', 'dealer', 'viewer']) {
      const response = await app.inject({ ...route, headers: role ? { 'test-role': role } : {} });
      assert.notEqual(response.statusCode, route.expected || 200, `${route.method} must reject ${role || 'anonymous'} access`);
    }
    const response = await app.inject({ ...route, headers: { 'test-role': 'owner' } });
    assert.equal(response.statusCode, route.expected || 200);
    assert.equal(response.headers['cache-control'], 'no-store');
  }
  assert.deepEqual(calls, [
    ['list', 'user-owner'], ['create', 'user-owner', 'Berlin'],
    ['update', 'user-owner', id], ['remove', 'user-owner', id],
  ]);
});
