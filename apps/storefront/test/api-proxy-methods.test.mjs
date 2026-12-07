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

test('API proxy allows scoped dealer center endpoints and keeps management/legacy dealer routes blocked', () => {
  const routeSource = readFileSync(new URL('../src/app/api/[...path]/route.ts', import.meta.url), 'utf8');
  const dealerBlockMatch = routeSource.match(/const DEALER_RULES:\s*Rule\[\]\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(dealerBlockMatch, 'DEALER_RULES must be defined in /api/[...path]/route.ts');

  const dealerRules = [...dealerBlockMatch[1].matchAll(/\{\s*method:\s*'([A-Z]+)'\s*,\s*pattern:\s*(\/.*?\/)\s*\}/g)]
    .map((m) => ({ method: m[1], pattern: new RegExp(m[2].slice(1, -1)) }));
  const allowsDealer = (method, pathname) => dealerRules.some((r) => r.method === method && r.pattern.test(pathname));

  const uuid = '01950000-0000-7000-8000-000000000001';
  for (const pathname of [
    '/api/portal/dealer/center/profile',
    '/api/portal/dealer/center/catalog',
    '/api/portal/dealer/center/orders',
    '/api/portal/dealer/center/vehicles',
    '/api/portal/dealer/center/vehicle-requests',
    '/api/portal/dealer/center/service-requests',
    '/api/portal/dealer/center/store-appointments',
    '/api/portal/dealer/center/resources',
    `/api/portal/dealer/center/resources/${uuid}/file`,
    '/api/portal/dealer/center/notices',
    '/api/portal/dealer/center/benefits',
    '/api/portal/dealer/center/notifications',
  ]) {
    assert.equal(allowsDealer('GET', pathname), true, `GET ${pathname} should be allowed`);
  }

  for (const pathname of [
    '/api/portal/dealer/center/orders',
    `/api/portal/dealer/center/orders/${uuid}/respond`,
    `/api/portal/dealer/center/orders/${uuid}/receive`,
    '/api/portal/dealer/center/vehicle-requests',
    '/api/portal/dealer/center/service-requests',
    `/api/portal/dealer/center/notices/${uuid}/read`,
    `/api/portal/dealer/center/notifications/${uuid}/read`,
    '/api/portal/dealer/center/store-appointments/slots',
    `/api/portal/dealer/center/store-appointments/slots/${uuid}/close`,
    `/api/portal/dealer/center/store-appointments/${uuid}/status`,
    '/api/portal/dealer/center/benefits/awards',
  ]) {
    assert.equal(allowsDealer('POST', pathname), true, `POST ${pathname} should be allowed`);
  }

  for (const [method, pathname] of [
    ['GET', '/api/portal/dealer/orders'],
    ['POST', '/api/portal/dealer/orders'],
    ['GET', '/api/portal-management/dealer-orders'],
    ['GET', '/api/portal-management/accounts'],
    ['POST', `/api/portal/dealer/center/orders/${uuid}/cancel`],
  ]) {
    assert.equal(allowsDealer(method, pathname), false, `${method} ${pathname} must remain blocked`);
  }
});
