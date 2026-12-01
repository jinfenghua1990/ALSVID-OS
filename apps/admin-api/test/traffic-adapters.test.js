'use strict';

const crypto = require('node:crypto');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const traffic = require('../traffic');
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
