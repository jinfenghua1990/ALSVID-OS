import assert from 'node:assert/strict';
import test from 'node:test';
import { supportsApiProxyMethod } from '../src/lib/api-proxy-methods.mjs';

test('API proxy supports only the declared HTTP methods, including owner deletes', () => {
  for (const method of ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal(supportsApiProxyMethod(method), true, `${method} should be allowed`);
  }
  for (const method of ['OPTIONS', 'TRACE', 'CONNECT']) {
    assert.equal(supportsApiProxyMethod(method), false, `${method} should remain blocked`);
  }
});
