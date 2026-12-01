const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveHomepageMigration, handleHomepageMigration } = require('../homepage-migration');
const Fastify = require('fastify');
const fastifyStatic = require('@fastify/static');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { signPreviewToken, verifyPreviewToken } = require('../layout-preview-token');

const options = { origin: 'https://shop.example', getUser: async () => null, issueToken: () => ({ token: 'signed-token' }) };
test('homepage redirects retain locale and query, other routes do not redirect', async () => {
  for (const lang of ['zh', 'en', 'de']) {
    assert.deepEqual(await resolveHomepageMigration({ ...options, rawUrl: `/www/${lang}?source=menu` }), { status: 302, location: `https://shop.example/${lang}?source=menu` });
  }
  assert.equal(await resolveHomepageMigration({ ...options, rawUrl: '/www/zh/products' }), null);
  assert.deepEqual(await resolveHomepageMigration({ ...options, rawUrl: '/www/zh', origin: '' }), { status: 503, message: '官网首页尚未配置商城前台地址，请联系管理员' });
  assert.deepEqual(await resolveHomepageMigration({ ...options, rawUrl: '/www/zh', origin: 'https://evil.example/path' }), { status: 503, message: '官网首页尚未配置商城前台地址，请联系管理员' });
});

test('Fastify sends the migration result and preserves legacy fallback for unrelated paths', async t => {
  const app = Fastify();
  t.after(() => app.close());
  app.setNotFoundHandler(async (req, reply) => {
    if (await handleHomepageMigration(req, reply, options)) return reply;
    return reply.code(404).send('not homepage');
  });
  const home = await app.inject('/www/zh?source=menu');
  assert.equal(home.statusCode, 302);
  assert.equal(home.headers.location, 'https://shop.example/zh?source=menu');
  assert.equal(home.headers['cache-control'], 'no-store');
  assert.equal(home.headers['referrer-policy'], 'no-referrer');
  const draft = await app.inject('/www/zh?draft=1');
  assert.equal(draft.statusCode, 403);
  assert.equal(draft.headers['x-robots-tag'], 'noindex, nofollow');
  assert.equal((await app.inject('/www/zh/products')).statusCode, 404);
});
test('legacy draft preview requires an administrator and configured token', async () => {
  const rawUrl = '/www/de?draft=1';
  assert.deepEqual(await resolveHomepageMigration({ ...options, rawUrl }), { status: 403 });
  assert.deepEqual(await resolveHomepageMigration({ ...options, rawUrl, getUser: async () => ({ role: 'viewer' }) }), { status: 403 });
  assert.deepEqual(await resolveHomepageMigration({ ...options, rawUrl, getUser: async () => { throw Error('authentication unavailable'); } }), { status: 503 });
  assert.deepEqual(await resolveHomepageMigration({ ...options, rawUrl, getUser: async () => ({ role: 'admin' }), issueToken: () => null }), { status: 503 });
  const result = await resolveHomepageMigration({ ...options, rawUrl, getUser: async () => ({ role: 'admin' }) });
  assert.equal(result.status, 302);
  const target = new URL(result.location);
  assert.equal(target.pathname, '/api/preview');
  assert.equal(target.searchParams.get('locale'), 'de');
  assert.equal(target.searchParams.get('token'), 'signed-token');
});

test('Fastify draft redirect signs a token that the existing preview verifier accepts', async t => {
  const previous = process.env.ALSVID_PREVIEW_SECRET;
  process.env.ALSVID_PREVIEW_SECRET = 'isolated-test-preview-secret-32-bytes';
  t.after(() => { if (previous === undefined) delete process.env.ALSVID_PREVIEW_SECRET; else process.env.ALSVID_PREVIEW_SECRET = previous; });
  const app = Fastify();
  t.after(() => app.close());
  app.setNotFoundHandler(async (req, reply) => {
    if (await handleHomepageMigration(req, reply, { origin: 'https://shop.example', getUser: async () => ({ role: 'admin' }), issueToken: signPreviewToken })) return reply;
    return reply.code(404).send();
  });
  const response = await app.inject('/www/en?draft=1');
  assert.equal(response.statusCode, 302);
  assert.equal(response.headers['cache-control'], 'no-store');
  const url = new URL(response.headers.location);
  assert.equal(url.searchParams.get('locale'), 'en');
  assert.deepEqual(verifyPreviewToken(url.searchParams.get('token')), { ok: true, locale: 'en' });
});

test('migration runs after the same static plugin used by the application', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'alsvid-home-static-'));
  fs.writeFileSync(path.join(root, 'index.html'), 'legacy index');
  const app = Fastify();
  t.after(async () => { await app.close(); fs.rmSync(root, { recursive: true, force: true }); });
  app.register(fastifyStatic, { root });
  app.setNotFoundHandler(async (req, reply) => {
    if (await handleHomepageMigration(req, reply, options)) return reply;
    return reply.type('text/html').send(fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
  });
  const home = await app.inject('/www/de');
  assert.equal(home.statusCode, 302);
  assert.equal(home.headers.location, 'https://shop.example/de');
  const product = await app.inject('/www/de/products');
  assert.equal(product.statusCode, 200);
  assert.equal(product.body, 'legacy index');
});

test('homepage without a configured storefront never falls back to the old admin page', async t => {
  const app = Fastify();
  t.after(() => app.close());
  app.setNotFoundHandler(async (req, reply) => {
    if (await handleHomepageMigration(req, reply, { ...options, origin: '' })) return reply;
    return reply.code(404).send('not homepage');
  });
  const response = await app.inject('/www/en');
  assert.equal(response.statusCode, 503);
  assert.equal(response.body, '官网首页尚未配置商城前台地址，请联系管理员');
});
