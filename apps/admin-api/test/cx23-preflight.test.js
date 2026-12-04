'use strict';
// UNIT_TEST_NO_DATABASE: validates CX23 runtime/init/migration/preflight contracts without database connections.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateCx23Environment } = require('../cx23-preflight');
const { validateCx23ComposeConfig } = require('../../../scripts/cx23/preflight-config');

test('CX23 runtime preflight rejects placeholders, short secrets, and non-strict layout mode', () => {
  const validEnv = {
    ALSVID_DATABASE_TARGET: 'cx23',
    DATABASE_URL: 'postgresql://alsvid_app:secret-pass@postgres:5432/alsvid',
    OBJECT_STORAGE_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
    OBJECT_STORAGE_BUCKET: 'alsvid-prod',
    OBJECT_STORAGE_ACCESS_KEY: 'r2-key',
    OBJECT_STORAGE_SECRET_KEY: 'r2-secret',
    ALSVID_STOREFRONT_ORIGIN: 'http://storefront:8091',
    ALSVID_STOREFRONT_PUBLIC_ORIGIN: 'https://www.alsvidbike.com',
    ALSVID_PUBLIC_ORIGINS: 'https://admin.alsvidbike.com',
    ALSVID_PREVIEW_SECRET: 'p'.repeat(32),
    ALSVID_REVALIDATE_TOKEN: 'r'.repeat(16),
    ALSVID_LAYOUT_VERSION_STRICT: '1',
  };
  assert.doesNotThrow(() => validateCx23Environment(validEnv));
  assert.throws(() => validateCx23Environment({ ...validEnv, OBJECT_STORAGE_BUCKET: 'REPLACE' }), /placeholders/);
  assert.throws(() => validateCx23Environment({ ...validEnv, ALSVID_PREVIEW_SECRET: 'short' }), /at least 32 bytes/);
  assert.throws(() => validateCx23Environment({ ...validEnv, ALSVID_REVALIDATE_TOKEN: 'short' }), /at least 16 bytes/);
  assert.throws(() => validateCx23Environment({ ...validEnv, ALSVID_LAYOUT_VERSION_STRICT: '0' }), /STRICT=1/);
  assert.doesNotThrow(() => validateCx23Environment({ ALSVID_DATABASE_TARGET: 'neon' }));
});

test('init-postgres and migrate enforce owner role on CX23 and schema avoids 074 column collision', () => {
  const apiDir = path.resolve(__dirname, '..');
  const initSrc = fs.readFileSync(path.join(apiDir, 'init-postgres.js'), 'utf8');
  const migrateSrc = fs.readFileSync(path.join(apiDir, 'migrate.js'), 'utf8');
  const schemaSrc = fs.readFileSync(path.join(apiDir, 'schema.sql'), 'utf8');

  assert.match(initSrc, /assertMigrationDatabase\(process\.env\.DATABASE_URL\)/);
  assert.doesNotMatch(initSrc, /seedBaseline/);
  assert.match(migrateSrc, /assertMigrationDatabase\(connectionString\)/);
  assert.match(migrateSrc, /seedBaselineWithClient\(client\)/);
  assert.doesNotMatch(schemaSrc, /create table if not exists skus[\s\S]*?attributes jsonb/i);
});

test('CX23 compose structure validator verifies immutable digests and fresh-DB scripts without requiring Neon export', () => {
  const digest = 'sha256:' + 'a'.repeat(64);
  const logging = { driver: 'json-file', options: { 'max-size': '30m', 'max-file': '3' } };
  const sampleConfig = {
    services: {
      postgres: {
        image: `postgres:18@${digest}`,
        logging,
        volumes: [{ target: '/var/lib/postgresql' }],
        environment: { POSTGRES_DB: 'alsvid', POSTGRES_USER: 'postgres', ALSVID_DATABASE_USER: 'alsvid_owner', ALSVID_APP_USER: 'alsvid_app', ALSVID_BACKUP_USER: 'alsvid_backup' },
      },
      admin: {
        profiles: ['app'],
        image: `ghcr.io/jinfenghua1990/alsvid-admin@${digest}`,
        logging,
        mem_limit: '768m',
        cpus: '1.0',
        volumes: [{ source: 'backup_store', target: '/var/lib/alsvid-backups', read_only: true }],
        environment: { ALSVID_DATABASE_TARGET: 'cx23', ALSVID_DATABASE_HOST: 'postgres', ALSVID_DATABASE_USER: 'alsvid_app', ALSVID_PUBLIC_ORIGINS: 'https://admin.alsvidbike.com', ALSVID_STOREFRONT_PUBLIC_ORIGIN: 'https://www.alsvidbike.com', ALSVID_LAYOUT_VERSION_STRICT: '1' },
      },
      storefront: {
        profiles: ['app'],
        image: `ghcr.io/jinfenghua1990/alsvid-storefront@${digest}`,
        logging,
        mem_limit: '768m',
        cpus: '0.75',
        environment: { SITE_URL: 'https://www.alsvidbike.com' },
      },
      gateway: { profiles: ['app'], image: `nginx:1.30.8-alpine@${digest}`, logging },
      cloudflared: { profiles: ['app'], image: `cloudflare/cloudflared:2026.2.0@${digest}`, logging },
      backup: { profiles: ['backup'], image: `ghcr.io/jinfenghua1990/alsvid-backup@${digest}`, logging, mem_limit: '384m', cpus: '0.50', volumes: [{ source: 'backup_store', target: '/var/lib/alsvid-backups' }] },
      restore: { profiles: ['restore'], image: `ghcr.io/jinfenghua1990/alsvid-backup@${digest}`, logging, mem_limit: '384m', cpus: '0.50', entrypoint: ['/usr/local/bin/alsvid-restore-cx23'] },
    },
  };
  const valid = validateCx23ComposeConfig(sampleConfig, { checkHostFiles: false });
  assert.equal(valid.ok, true, valid.errors.join('; '));

  const bad = validateCx23ComposeConfig({
    ...sampleConfig,
    services: { ...sampleConfig.services, admin: { ...sampleConfig.services.admin, image: 'ghcr.io/jinfenghua1990/alsvid-admin:latest' } },
  }, { checkHostFiles: false });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some(e => e.includes('SHA256 digest')));
});
