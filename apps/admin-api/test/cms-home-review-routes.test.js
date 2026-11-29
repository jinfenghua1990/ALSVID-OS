'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.ALSVID_PREVIEW_SECRET = 'unit-test-cms-home-review-secret-32-bytes';
const { registerCmsRoutes } = require('../cms');

function setup(pageOverride = {}) {
  const routes = new Map(), calls = [];
  const page = { id: '01954f2a-3a7b-7d91-8c4d-123456789abc', pageType: 'home', locale: 'de', path: '/', revision: 5, status: 'active', draft: { blocks: [{ id: 'hero' }] }, ...pageOverride };
  const cms = {
    get: async id => { assert.equal(id, page.id); return page; },
    publicPage: async (locale, path, options) => { calls.push({ locale, path, options }); return { id: page.id, locale, path, blocks: page.draft.blocks }; },
  };
  registerCmsRoutes({ route: route => routes.set(`${route.method} ${route.url}`, route) }, cms);
  const invoke = async (key, req, reply = {}) => {
    Object.assign(reply, {
      header(name, value) { this.headers ||= {}; this.headers[name] = value; return this; },
      code(status) { this.statusCode = status; return this; },
      send(body) { this.body = body; return body; },
    });
    return routes.get(key).handler(req, reply);
  };
  return { page, calls, invoke };
}

test('CMS homepage review returns the exact revision draft with no-store headers', async () => {
  const { page, calls, invoke } = setup();
  const session = await invoke('POST /api/cms/pages/:id/home-review', {
    params: { id: page.id }, body: { revision: page.revision }, user: { id: 'admin-1', role: 'admin' },
  });
  const slot = session.slots.find(item => item.locale === 'de' && item.device === 'desktop');
  const reply = {};
  const preview = await invoke('GET /api/cms/home-review-preview', { query: { token: slot.token, locale: 'de' } }, reply);
  assert.equal(preview.draft, true);
  assert.equal(typeof preview.receipt, 'string');
  assert.equal(reply.headers['Cache-Control'], 'no-store');
  assert.equal(reply.headers['X-Robots-Tag'], 'noindex, nofollow');
  assert.deepEqual(calls[0], { locale: 'de', path: '/', options: { draft: true, pageId: page.id, expectedRevision: page.revision } });
});

test('CMS custom content review previews the exact requested page and is no-store', async () => {
  const { page, calls, invoke } = setup({ pageType: 'custom', locale: 'en', path: '/custom-guide' });
  const session = await invoke('POST /api/cms/pages/:id/content-review', {
    params: { id: page.id }, body: { revision: page.revision }, user: { id: 'admin-1', role: 'admin' },
  });
  const slot = session.slots.find(item => item.locale === 'en' && item.device === 'mobile');
  const reply = {};
  const preview = await invoke('GET /api/cms/content-review-preview', { query: { token: slot.token, locale: 'en' } }, reply);
  assert.equal(preview.page.path, '/custom-guide');
  assert.equal(preview.draft, true);
  assert.equal(reply.headers['Cache-Control'], 'no-store');
  assert.deepEqual(calls[0], { locale: 'en', path: '/custom-guide', options: { draft: true, pageId: page.id, expectedRevision: page.revision } });
});

test('CMS brand page can start its custom content review', async () => {
  const { page, invoke } = setup({ pageType: 'custom', locale: 'de', path: '/brand' });
  const session = await invoke('POST /api/cms/pages/:id/content-review', {
    params: { id: page.id }, body: { revision: page.revision }, user: { id: 'admin-1', role: 'admin' },
  });
  assert.ok(session.slots.some(item => item.locale === 'de' && item.device === 'desktop'));
});

test('CMS review refuses paths currently rendered by dedicated storefront pages', async () => {
  const { page, invoke } = setup({ pageType: 'custom', locale: 'en', path: '/services' });
  const reply = {};
  const result = await invoke('POST /api/cms/pages/:id/content-review', {
    params: { id: page.id }, body: { revision: page.revision }, user: { id: 'admin-1', role: 'admin' },
  }, reply);
  assert.equal(reply.statusCode, 409);
  assert.match(result.error, /专用前台页面接管/);
});

test('CMS homepage review rejects a stale revision and a token used for another locale', async () => {
  const { page, invoke } = setup();
  const staleReply = {};
  const stale = await invoke('POST /api/cms/pages/:id/home-review', {
    params: { id: page.id }, body: { revision: page.revision - 1 }, user: { id: 'admin-1', role: 'admin' },
  }, staleReply);
  assert.equal(staleReply.statusCode, 409);
  assert.match(stale.error, /草稿已修改/);

  const session = await invoke('POST /api/cms/pages/:id/home-review', {
    params: { id: page.id }, body: { revision: page.revision }, user: { id: 'admin-1', role: 'admin' },
  });
  const reply = {};
  const denied = await invoke('GET /api/cms/home-review-preview', { query: { token: session.slots[0].token, locale: 'en' } }, reply);
  assert.equal(reply.statusCode, 403);
  assert.equal(denied.error, '预览凭证与当前页面不匹配');
});
