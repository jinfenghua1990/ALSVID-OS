import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteUrl } from '../src/lib/origins.ts';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function withEnv(env, fn) {
  const saved = { ...process.env };
  for (const key of ['NODE_ENV', 'SITE_URL', 'SITE_ORIGINS']) delete process.env[key];
  Object.assign(process.env, env);
  try { return fn(); } finally {
    for (const key of ['NODE_ENV', 'SITE_URL', 'SITE_ORIGINS']) delete process.env[key];
    Object.assign(process.env, saved);
  }
}

test('seo origin: production loopback SITE_URL never reaches canonical/sitemap', () => {
  // 构建期 Dockerfile 占位与误配都不能把 127.0.0.1 烘进线上 SEO 地址
  for (const value of ['http://127.0.0.1:8091', 'http://localhost:8091', 'http://[::1]:8091', 'https://alsvid.local']) {
    withEnv({ NODE_ENV: 'production', SITE_URL: value }, () => assert.equal(siteUrl(), '', value));
  }
  withEnv({ NODE_ENV: 'production' }, () => assert.equal(siteUrl(), ''));
  withEnv({ NODE_ENV: 'production', SITE_URL: 'https://www.alsvidbike.com/' }, () =>
    assert.equal(siteUrl(), 'https://www.alsvidbike.com'));
});

test('seo origin: development keeps loopback for local preview', () => {
  withEnv({ NODE_ENV: 'development', SITE_URL: 'http://127.0.0.1:8091' }, () =>
    assert.equal(siteUrl(), 'http://127.0.0.1:8091'));
});

test('seo origin: sitemap renders at runtime, absolute media never falls back to internal API', () => {
  assert.match(read('src/app/sitemap.ts'), /export const dynamic = 'force-dynamic'/);
  const api = read('src/lib/alsvid-api.ts');
  assert.doesNotMatch(api, /canonicalSiteUrl\(\) \|\| apiUrl/);
  assert.match(api, /canonicalSiteUrl\(\) \|\| 'https:\/\/www\.alsvidbike\.com'/);
  // 构建期静态产物（metadataBase/robots）求值时也必须是正式域名
  const dockerfile = readFileSync(new URL('../../../infra/docker/Dockerfile.v2-storefront', import.meta.url), 'utf8');
  assert.match(dockerfile, /SITE_URL=https:\/\/www\.alsvidbike\.com/);
  assert.doesNotMatch(dockerfile, /SITE_URL=http:\/\/127\.0\.0\.1/);
});
