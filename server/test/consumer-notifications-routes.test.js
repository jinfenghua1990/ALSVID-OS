const { test } = require('node:test');
const assert = require('node:assert/strict');
const Fastify = require('fastify');
const { apiAccessHook } = require('../access-policy');
const { registerConsumerNotificationRoutes } = require('../consumer-notifications');

test('consumer notifications are private, owner-only and mark actions delegate to the current account', async (t) => {
  const calls = [];
  const app = Fastify();
  app.addHook('onRequest', apiAccessHook({ user: async (role) => role ? { role, id: `user-${role}` } : null }, (req) => req.headers['test-role']));
  registerConsumerNotificationRoutes(app, {
    async list(user, page) { calls.push(['list', user.id, page]); return { items: [], hasMore: false, unreadCount: 0 }; },
    async markRead(user, id) { calls.push(['read', user.id, id]); return { id, readAt: '2026-11-28T00:00:00Z' }; },
    async markAllRead(user) { calls.push(['read-all', user.id]); return { updated: 2 }; },
  });
  t.after(() => app.close());
  const routes = [
    { method: 'GET', url: '/api/portal/consumer/notifications?page=2' },
    { method: 'PATCH', url: '/api/portal/consumer/notifications/018e6e58-3921-789a-bcde-1234567890ab/read' },
    { method: 'POST', url: '/api/portal/consumer/notifications/read-all' },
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
    ['list', 'user-owner', 2],
    ['read', 'user-owner', '018e6e58-3921-789a-bcde-1234567890ab'],
    ['read-all', 'user-owner'],
  ]);
});
