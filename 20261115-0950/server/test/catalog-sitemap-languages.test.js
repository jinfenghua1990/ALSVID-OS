const { test } = require('node:test');
const assert = require('node:assert/strict');
const Fastify = require('fastify');
const { registerCatalogRoutes } = require('../catalog');

test('sitemap exposes only published languages for each product', async t => {
  const app = Fastify();
  t.after(() => app.close());
  registerCatalogRoutes(app, {
    catalog: { sitemapProducts: async () => [
      { id: 'bike-one', languages: ['zh', 'de'] },
      { id: 'bike-two', languages: ['en'] },
    ] },
  });
  const response = await app.inject({ method: 'GET', url: '/sitemap.xml' });
  assert.equal(response.statusCode, 200);
  for (const path of ['/catalog/zh/bike-one', '/catalog/de/bike-one', '/catalog/en/bike-two']) {
    assert.ok(response.body.includes(path), path);
  }
  for (const path of ['/catalog/en/bike-one', '/catalog/zh/bike-two', '/catalog/de/bike-two']) {
    assert.equal(response.body.includes(path), false, path);
  }
});
