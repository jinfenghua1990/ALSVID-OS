'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { registerCmsRoutes } = require('../cms');

function setup() {
  const routes = new Map();
  const calls = [];
  const cms = {
    publicLegalPaths: async locale => {
      calls.push(locale);
      return ['/legal/privacy', '/legal/terms'];
    },
  };
  registerCmsRoutes({ route: route => routes.set(`${route.method} ${route.url}`, route) }, cms);
  const invoke = async (route, req) => {
    const reply = {
      headers: {},
      header(name, value) { this.headers[name] = value; return this; },
      code(statusCode) { this.statusCode = statusCode; return this; },
      send(body) { this.body = body; return body; },
    };
    return { result: await route.handler(req, reply), reply };
  };
  return { routes, calls, invoke };
}

test('public legal-paths route forwards the requested locale and remains public', async () => {
  const { routes, calls, invoke } = setup();
  const route = routes.get('GET /api/cms/pages/legal-paths');
  assert.equal(route.config.publicCatalog, true);
  const { result, reply } = await invoke(route, { query: { locale: 'de' } });
  assert.deepEqual(result, ['/legal/privacy', '/legal/terms']);
  assert.deepEqual(calls, ['de']);
  assert.equal(reply.headers['Cache-Control'], 'public, max-age=60');
});

test('public legal-paths route passes an empty locale through for service validation', async () => {
  const { routes, calls, invoke } = setup();
  const route = routes.get('GET /api/cms/pages/legal-paths');
  await invoke(route, { query: {} });
  assert.deepEqual(calls, ['']);
});

test('storefront proxy exposes the legal-path endpoint only as public GET', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'app', 'api', '[...path]', 'route.ts'), 'utf8');
  assert.ok(source.includes("{ method: 'GET', pattern: /^\\/api\\/cms\\/pages\\/legal-paths$/ },"));
});
