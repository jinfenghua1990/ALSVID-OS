import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { supportsApiProxyMethod } from '../src/lib/api-proxy-methods.mjs';

test('API proxy supports only the declared HTTP methods, including owner deletes', () => {
  const routeSource = readFileSync(new URL('../src/app/api/[...path]/route.ts', import.meta.url), 'utf8');
  for (const method of ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal(supportsApiProxyMethod(method), true, `${method} should be allowed`);
    assert.match(routeSource, new RegExp(`export\\s+async\\s+function\\s+${method}\\b`), `${method} handler must be exported by /api/[...path]/route.ts`);
  }
  for (const method of ['OPTIONS', 'TRACE', 'CONNECT']) {
    assert.equal(supportsApiProxyMethod(method), false, `${method} should remain blocked`);
  }
});
