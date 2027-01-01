'use strict';
// UNIT_TEST_NO_DATABASE：纯单元测试，注入假 pgService，不连任何数据库。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHealth } = require('../health');

const reply = () => {
  const r = { statusCode: 200, code(c) { r.statusCode = c; return r; } };
  return r;
};

test('database connected: liveness and readiness both ok', async () => {
  const health = createHealth({
    pgService: { health: async () => ({ pendingOptionalMigrations: ['201_shop_pricing_config.sql'] }) },
    objectStorage: {},
    port: 8089,
    cacheTtlMs: 0,
    diskProbe: () => 42,
  });
  const live = await health.liveness();
  assert.equal(live.ok, true);
  assert.equal(live.database, 'connected');
  assert.equal(live.degraded, false);
  assert.equal(live.storage, 'postgres');
  assert.equal(live.objectStorageConfigured, true);
  assert.deepEqual(live.pendingOptionalMigrations, ['201_shop_pricing_config.sql']);
  const r = reply();
  const ready = await health.readiness(null, r);
  assert.equal(r.statusCode, 200);
  assert.equal(ready.ok, true);
});

test('database down: liveness stays 200-shaped but ok:false/degraded, readiness 503', async () => {
  // 2027-01-01 官网 502 回归：数据库断不能再把 storefront 健康门禁拖死，
  // 但 body 必须如实报 ok:false，不能冒充健康。
  const health = createHealth({
    pgService: { health: async () => { const e = new Error('connect ECONNREFUSED'); e.code = 'ECONNREFUSED'; throw e; } },
    objectStorage: {},
    port: 8089,
    cacheTtlMs: 0,
    diskProbe: () => 42,
  });
  const live = await health.liveness();
  assert.equal(live.ok, false);
  assert.equal(live.database, 'unavailable');
  assert.equal(live.degraded, true);
  assert.equal(live.error, '数据库连接不可用');
  assert.equal(live.databaseError, 'refused');
  assert.equal(live.storage, 'postgres');
  assert.equal(live.objectStorageConfigured, true);
  const r = reply();
  await health.readiness(null, r);
  assert.equal(r.statusCode, 503);
});

test('migrations pending is reported distinctly from connection failure', async () => {
  const health = createHealth({
    pgService: { health: async () => { const e = new Error('x'); e.code = 'ALSVID_MIGRATIONS_PENDING'; throw e; } },
    objectStorage: null,
    port: 8089,
    cacheTtlMs: 0,
    diskProbe: () => 42,
  });
  const live = await health.liveness();
  assert.equal(live.ok, false);
  assert.equal(live.database, 'migrations-pending');
  assert.equal(live.error, '数据库迁移未完成');
  assert.equal(live.objectStorageConfigured, false);
});

test('unconfigured database is degraded, not healthy', async () => {
  const health = createHealth({ pgService: null, objectStorage: null, port: 8089, cacheTtlMs: 0, diskProbe: () => 42 });
  const live = await health.liveness();
  assert.equal(live.ok, false);
  assert.equal(live.database, 'unconfigured');
  assert.equal(live.storage, null);
  const r = reply();
  await health.readiness(null, r);
  assert.equal(r.statusCode, 503);
});

test('hung database probe times out fast instead of hanging liveness', async t => {
  // The standalone runner has no HTTP listener to keep the unref'ed probe alive.
  const listener = setTimeout(() => {}, 2000);
  t.after(() => clearTimeout(listener));
  const health = createHealth({
    pgService: { health: () => new Promise(() => {}) },
    objectStorage: {},
    port: 8089,
    probeTimeoutMs: 50,
    cacheTtlMs: 0,
    diskProbe: () => 42,
  });
  const started = Date.now();
  const live = await health.liveness();
  assert.ok(Date.now() - started < 1000);
  assert.equal(live.ok, false);
  assert.equal(live.database, 'unavailable');
});

const connectedPg = { health: async () => ({ pendingOptionalMigrations: [] }) };

test('disk warning (>=80%): degraded but still ok and ready', async () => {
  const health = createHealth({ pgService: connectedPg, objectStorage: {}, port: 8089, cacheTtlMs: 0, diskProbe: () => 85 });
  const live = await health.liveness();
  assert.equal(live.ok, true);
  assert.equal(live.degraded, true);
  assert.deepEqual(live.disk, { usedPercent: 85, level: 'warning' });
  const r = reply();
  await health.readiness(null, r);
  assert.equal(r.statusCode, 200);
});

test('disk critical (>=90%): ok:false and readiness 503, liveness body still returned', async () => {
  const health = createHealth({ pgService: connectedPg, objectStorage: {}, port: 8089, cacheTtlMs: 0, diskProbe: () => 95 });
  const live = await health.liveness();
  assert.equal(live.ok, false);
  assert.equal(live.degraded, true);
  assert.equal(live.database, 'connected');
  assert.deepEqual(live.disk, { usedPercent: 95, level: 'critical' });
  const r = reply();
  await health.readiness(null, r);
  assert.equal(r.statusCode, 503);
});

test('disk probe failure: level unknown, does not degrade or block readiness', async () => {
  const health = createHealth({ pgService: connectedPg, objectStorage: {}, port: 8089, cacheTtlMs: 0, diskProbe: () => { throw new Error('statfs failed'); } });
  const live = await health.liveness();
  assert.equal(live.ok, true);
  assert.equal(live.degraded, false);
  assert.deepEqual(live.disk, { level: 'unknown' });
});
