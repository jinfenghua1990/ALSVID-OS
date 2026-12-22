const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('consumer account methods are exposed by the Next route and remain path-scoped', () => {
  const route = fs.readFileSync(path.join(__dirname, '../../storefront/src/app/api/[...path]/route.ts'), 'utf8');
  const methods = fs.readFileSync(path.join(__dirname, '../../storefront/src/lib/api-proxy-methods.mjs'), 'utf8');
  assert.match(route, /supportsApiProxyMethod\(method\)/);
  assert.match(methods, /new Set\(\['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'\]\)/);
  assert.ok(route.includes("{ method: 'PATCH', pattern: /^\\/api\\/portal\\/consumer\\/notifications\\/[0-9a-fA-F-]{36}\\/read$/ }"));
  assert.ok(route.includes("{ method: 'DELETE', pattern: /^\\/api\\/portal\\/consumer\\/addresses\\/[0-9a-fA-F-]{36}$/ }"));
  assert.ok(route.includes('if (!isAllowed(method, pathname))'));
});
