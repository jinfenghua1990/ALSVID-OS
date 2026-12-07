'use strict';

const crypto = require('node:crypto');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Fastify = require('fastify');
const traffic = require('../traffic');
const { registerCatalogRoutes } = require('../catalog');
const { createPlausibleAdapter } = require('../adapters/traffic/plausible');
const { createGscAdapter } = require('../adapters/traffic/gsc');
const { createSerpBearAdapter } = require('../adapters/traffic/serpbear');
const { createGoAccessAdapter } = require('../adapters/traffic/goaccess');
const { createCloudflareAdapter } = require('../adapters/traffic/cloudflare');
const { createLighthouseAdapter, createCruxAdapter } = require('../adapters/traffic/webvitals');

test('all 7 traffic sources have sync adapters registered (no NOT_IMPLEMENTED)', async () => {
  const mockPool = {
    async query(sql) {
      if (sql.includes('FROM seo_traffic_sources')) return { rows: [] };
      return { rows: [], rowCount: 0 };
    },
  };
  traffic.setPool(mockPool);
  try {
    const list = await traffic.listSources();
    assert.equal(list.length, 7);
    for (const src of list) {
      assert.equal(src.syncReady, true, `${src.source} should have syncReady=true`);
    }
    await assert.rejects(() => traffic.syncSource('plausible', {}), /尚未配置/);
  } finally {
    traffic.setPool(null);
  }
});

test('Plausible, SerpBear, GoAccess, Cloudflare, Lighthouse, CrUX & GSC adapters fetch cleanly', async () => {
  const plausible = createPlausibleAdapter({
    fetchImpl: async (url) => {
      if (url.includes('/stats/aggregate')) return { ok: true, status: 200, text: async () => JSON.stringify({ results: { visitors: { value: 120 }, pageviews: { value: 340 }, visits: { value: 150 }, bounce_rate: { value: 42 } } }) };
      return { ok: true, status: 200, text: async () => JSON.stringify({ results: [{ source: 'Google', visitors: 80 }] }) };
    },
  });
  const pRes = await plausible.fetch({ config: { baseUrl: 'https://plausible.test', siteId: 'alsvidbike.com', apiToken: 'tok' } });
  assert.equal(pRes.metrics.uv, 120);
  assert.equal(pRes.metrics.pv, 340);

  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const gsc = createGscAdapter({
    fetchImpl: async (url, init) => {
      if (url.includes('oauth2.googleapis.com')) return { ok: true, status: 200, text: async () => JSON.stringify({ access_token: 'g_tok' }) };
      const body = JSON.parse(init.body);
      if (body.dimensions.length === 0) return { ok: true, status: 200, text: async () => JSON.stringify({ rows: [{ clicks: 55, impressions: 1200, ctr: 0.045, position: 8.4 }] }) };
      return { ok: true, status: 200, text: async () => JSON.stringify({ rows: [{ keys: ['faltrad'], clicks: 30, impressions: 500, position: 5.1 }] }) };
    },
  });
  const gRes = await gsc.fetch({ config: { propertyUrl: 'sc-domain:alsvidbike.com', serviceAccountKey: { client_email: 'sa@test.iam.gserviceaccount.com', private_key: pem } } });
  assert.equal(gRes.metrics.clicks, 55);
  assert.equal(gRes.metrics.queries[0].keys[0], 'faltrad');

  const sb = createSerpBearAdapter({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify([{ keyword: 'e-klapprad', position: 4 }]) }) });
  const sbRes = await sb.fetch({ config: { baseUrl: 'https://sb.test', apiKey: 'k' } });
  assert.equal(sbRes.metrics.rank, 4);

  const ga = createGoAccessAdapter({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ general: { total_requests: 999 }, status_codes: { data: [] }, browsers: { data: [] } }) }) });
  assert.equal((await ga.fetch({ config: { reportUrl: 'https://ga.test/report.json' } })).metrics.requests, 999);

  const cf = createCloudflareAdapter({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ data: { viewer: { zones: [{ httpRequests1dGroups: [{ sum: { requests: 1000, cachedRequests: 800, threats: 12 } }] }] } } }) }) });
  const cfRes = await cf.fetch({ config: { apiToken: 'cf', zoneId: 'z1' } });
  assert.equal(cfRes.metrics.cacheHitRate, 80);
  assert.equal(cfRes.metrics.blocked, 12);

  const lh = createLighthouseAdapter({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ lighthouseResult: { categories: { performance: { score: 0.96 } }, audits: { 'largest-contentful-paint': { numericValue: 1850 } } } }) }) });
  assert.equal((await lh.fetch({ config: { targetUrl: 'https://www.alsvidbike.com' } })).metrics.score, 96);

  const cr = createCruxAdapter({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ record: { metrics: { largest_contentful_paint: { percentiles: { p75: 2100 } } } } }) }) });
  assert.equal((await cr.fetch({ config: { apiKey: 'k', origin: 'https://www.alsvidbike.com' } })).metrics.lcp, 2100);
});

test('GET /api/seo/sync-log reads req.query.limit safely without ReferenceError', async (t) => {
  const limits = [];
  const mockPool = {
    async query(sql, params = []) {
      if (sql.includes('FROM seo_traffic_sync_log')) {
        limits.push(params[0]);
        return { rows: [{ source: 'plausible', status: 'ok', rowsSynced: 12 }] };
      }
      return { rows: [], rowCount: 0 };
    },
  };
  const app = Fastify();
  t.after(() => app.close());
  traffic.setPool(mockPool);
  t.after(() => traffic.setPool(null));
  registerCatalogRoutes(app, { catalog: {}, objectStorage: null });

  const res1 = await app.inject({ method: 'GET', url: '/api/seo/sync-log?limit=15' });
  assert.equal(res1.statusCode, 200);
  assert.equal(res1.json()[0].source, 'plausible');

  const res2 = await app.inject({ method: 'GET', url: '/api/seo/sync-log?limit=not-a-number' });
  assert.equal(res2.statusCode, 200);

  const res3 = await app.inject({ method: 'GET', url: '/api/seo/sync-log?limit=999' });
  assert.equal(res3.statusCode, 200);

  assert.deepEqual(limits, [15, 60, 200]);
});

test('conversionOverview queries all order statuses, isolates per-currency AOV, saveSource preserves secrets, and admin /robots.txt disallows crawling', async (t) => {
  const queries = [];
  const mockPool = {
    async query(sql, params = []) {
      queries.push(sql);
      if (sql.includes('FROM ecom_events')) return { rows: [{ event: 'ViewProduct', total: 100 }, { event: 'AddToCart', total: 20 }] };
      if (sql.includes('AS pending')) return { rows: [{ paid: 3, pending: 2, cancelled: 1 }] };
      if (sql.includes('GROUP BY o.currency')) {
        return {
          rows: [
            { currency: 'EUR', paid_count: 2, received_minor: 500000, refunded_minor: 0 },
            { currency: 'USD', paid_count: 1, received_minor: 300000, refunded_minor: 0 },
          ],
        };
      }
      if (sql.includes('AS refund_orders')) return { rows: [{ refund_orders: 0 }] };
      if (sql.includes('SELECT config FROM seo_traffic_sources')) {
        return { rows: [{ config: { baseUrl: 'https://plausible.test/', siteId: 'alsvidbike.com', apiToken: 'existing-secret-token' } }] };
      }
      if (sql.includes('INSERT INTO seo_traffic_sources')) {
        const stored = JSON.parse(params[3]);
        assert.equal(stored.apiToken, 'existing-secret-token');
        return { rows: [] };
      }
      return { rows: [], rowCount: 0 };
    },
  };
  traffic.setPool(mockPool);
  t.after(() => traffic.setPool(null));

  const overview = await traffic.conversionOverview(traffic.normalizeRange({ days: 30 }));
  const orderSql = queries.find((s) => s.includes('AS pending'));
  const outerWhereClause = orderSql.split(/FROM\s+storefront_orders/i)[1] || '';
  assert.ok(!outerWhereClause.includes('status IN'), 'conversionOverview must not filter out pending/cancelled in outer WHERE');
  assert.deepEqual(overview.orders, { paid: 3, pending: 2, cancelled: 1 });
  assert.equal(overview.money.byCurrency.find((c) => c.currency === 'EUR').aov, 2500);
  assert.equal(overview.money.byCurrency.find((c) => c.currency === 'USD').aov, 3000);

  await traffic.saveSource('plausible', { config: { baseUrl: 'https://plausible.test', siteId: 'alsvidbike.com', apiToken: '' }, enabled: true });

  const app = Fastify();
  t.after(() => app.close());
  registerCatalogRoutes(app, { catalog: {}, objectStorage: null });
  const robotsRes = await app.inject({ method: 'GET', url: '/robots.txt' });
  assert.equal(robotsRes.statusCode, 200);
  assert.equal(robotsRes.headers['cache-control'], 'public, max-age=300, must-revalidate');
  assert.equal(robotsRes.headers['x-robots-tag'], 'noindex, nofollow');
  assert.equal(robotsRes.body, 'User-agent: *\nDisallow: /\n');
});

test('applyAdminSecurityHeaders protects admin routes without blocking public storefront media indexing', async (t) => {
  const { applyAdminSecurityHeaders, applyAdminStaticHeaders } = require('../security-headers');
  const app = Fastify();
  t.after(() => app.close());
  const networkPolicy = { isPublicHost: (host) => String(host || '').includes('admin.alsvidbike.com') };
  app.addHook('onSend', async (request, reply, payload) => {
    applyAdminSecurityHeaders(reply, request, networkPolicy);
    return payload;
  });
  app.get('/api/health', async () => ({ ok: true }));
  app.get('/api/public/cms-media/1', async () => ({ ok: true }));

  const adminRes = await app.inject({ method: 'GET', url: '/api/health', headers: { host: 'admin.alsvidbike.com' } });
  assert.equal(adminRes.headers['x-content-type-options'], 'nosniff');
  assert.equal(adminRes.headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.equal(adminRes.headers['x-frame-options'], 'SAMEORIGIN');
  assert.equal(adminRes.headers['strict-transport-security'], 'max-age=31536000; includeSubDomains');
  assert.equal(adminRes.headers['x-robots-tag'], 'noindex, nofollow');

  const publicRes = await app.inject({ method: 'GET', url: '/api/public/cms-media/1', headers: { host: 'admin.alsvidbike.com' } });
  assert.equal(publicRes.headers['x-content-type-options'], 'nosniff');
  assert.equal(publicRes.headers['x-robots-tag'], undefined);

  const staticHeaders = new Map();
  applyAdminStaticHeaders({ setHeader: (k, v) => staticHeaders.set(k, v) });
  assert.equal(staticHeaders.get('X-Frame-Options'), 'SAMEORIGIN');
  assert.equal(staticHeaders.get('X-Robots-Tag'), 'noindex, nofollow');
});
