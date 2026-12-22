'use strict';
// UNIT_TEST_NO_DATABASE: this validates connection URL guards without opening a connection.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assertApplicationDatabase, assertMigrationDatabase } = require('../db-pool');

test('application database accepts only the explicitly configured isolated Neon test URL in test mode', () => {
  const keys = ['ALSVID_TEST_MODE', 'TEST_DATABASE_URL', 'ALSVID_DATABASE_TARGET'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const productionUrl = 'postgresql://user:pass@ep-shy-truth-b9laycln.c-7.eu-central-1.aws.neon.tech/ALSVID%20Production';
  const isolatedUrl = 'postgresql://user:pass@ep-test-example.c-7.eu-central-1.aws.neon.tech/alsvid_test';
  try {
    delete process.env.ALSVID_DATABASE_TARGET;
    process.env.ALSVID_TEST_MODE = '1';
    process.env.TEST_DATABASE_URL = isolatedUrl;
    assert.doesNotThrow(() => assertApplicationDatabase(isolatedUrl));
    assert.throws(() => assertApplicationDatabase(productionUrl), /refusing database fallback/);
    delete process.env.TEST_DATABASE_URL;
    assert.throws(() => assertApplicationDatabase(productionUrl), /refusing database fallback/);
    const inheritedDatabaseName = 'postgresql://user:pass@ep-test-branch-b9laycln.c-7.eu-central-1.aws.neon.tech/ALSVID%20Production';
    process.env.TEST_DATABASE_URL = inheritedDatabaseName;
    assert.doesNotThrow(() => assertApplicationDatabase(inheritedDatabaseName));
    process.env.TEST_DATABASE_URL = productionUrl;
    assert.throws(() => assertApplicationDatabase(productionUrl), /isolated Neon database/);
    process.env.TEST_DATABASE_URL = 'postgresql://user:pass@localhost/alsvid_test';
    assert.throws(() => assertApplicationDatabase(process.env.TEST_DATABASE_URL), /isolated Neon database/);
    process.env.TEST_DATABASE_URL = 'postgresql://user:pass@other.example/alsvid_test';
    assert.throws(() => assertApplicationDatabase(process.env.TEST_DATABASE_URL), /isolated Neon database/);
    process.env.TEST_DATABASE_URL = isolatedUrl;
    process.env.ALSVID_TEST_MODE = '0';
    assert.throws(() => assertApplicationDatabase(isolatedUrl), /Only the shared Neon ALSVID Production database is allowed/);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test('CX23 target requires the explicitly configured host, database, and runtime or owner role', () => {
  const keys = ['ALSVID_TEST_MODE', 'ALSVID_DATABASE_TARGET', 'ALSVID_DATABASE_HOST', 'ALSVID_DATABASE_NAME', 'ALSVID_DATABASE_USER'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    delete process.env.ALSVID_TEST_MODE;
    process.env.ALSVID_DATABASE_TARGET = 'cx23';
    process.env.ALSVID_DATABASE_HOST = 'postgres';
    process.env.ALSVID_DATABASE_NAME = 'alsvid';
    process.env.ALSVID_DATABASE_USER = 'alsvid_app';
    assert.doesNotThrow(() => assertApplicationDatabase('postgresql://alsvid_app:pass@postgres/alsvid'));
    assert.throws(() => assertApplicationDatabase('postgresql://alsvid_owner:pass@postgres/alsvid'));
    assert.doesNotThrow(() => assertMigrationDatabase('postgresql://alsvid_owner:pass@postgres/alsvid'));
    assert.throws(() => assertMigrationDatabase('postgresql://alsvid_app:pass@postgres/alsvid'));
    assert.throws(() => assertApplicationDatabase('postgresql://alsvid_app:pass@other/alsvid'));
    assert.throws(() => assertApplicationDatabase('postgresql://alsvid_app:pass@postgres/other'));
    assert.throws(() => assertApplicationDatabase('postgresql://alsvid_app:pass@postgres/alsvid?options=unsafe'));
    process.env.ALSVID_DATABASE_HOST = 'localhost';
    assert.throws(() => assertApplicationDatabase('postgresql://alsvid_app:pass@localhost/alsvid'));
    delete process.env.ALSVID_DATABASE_HOST;
    assert.throws(() => assertApplicationDatabase('postgresql://alsvid_app:pass@postgres/alsvid'));
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test('CX23 SSH tunnel is limited to the local development app and runtime role', () => {
  const keys = ['ALSVID_TEST_MODE', 'ALSVID_DATABASE_TARGET', 'ALSVID_DATABASE_HOST', 'ALSVID_DATABASE_NAME', 'ALSVID_CX23_SSH_TUNNEL', 'ALSVID_BIND_HOST', 'NODE_ENV'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    delete process.env.ALSVID_TEST_MODE;
    Object.assign(process.env, { ALSVID_DATABASE_TARGET: 'cx23', ALSVID_DATABASE_HOST: '127.0.0.1', ALSVID_DATABASE_NAME: 'alsvid_prod', ALSVID_CX23_SSH_TUNNEL: '1', ALSVID_BIND_HOST: '127.0.0.1', NODE_ENV: 'development' });
    assert.doesNotThrow(() => assertApplicationDatabase('postgresql://alsvid_app:pass@127.0.0.1:15432/alsvid_prod'));
    assert.throws(() => assertApplicationDatabase('postgresql://alsvid_app:pass@127.0.0.1:5432/alsvid_prod'));
    assert.throws(() => assertMigrationDatabase('postgresql://alsvid_owner:pass@127.0.0.1:15432/alsvid_prod'));
    process.env.NODE_ENV = 'production';
    assert.throws(() => assertApplicationDatabase('postgresql://alsvid_app:pass@127.0.0.1:15432/alsvid_prod'));
    process.env.NODE_ENV = 'development';
    process.env.ALSVID_BIND_HOST = '0.0.0.0';
    assert.throws(() => assertApplicationDatabase('postgresql://alsvid_app:pass@127.0.0.1:15432/alsvid_prod'));
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
