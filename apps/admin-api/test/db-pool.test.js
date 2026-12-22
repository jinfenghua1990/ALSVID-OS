'use strict';
// UNIT_TEST_NO_DATABASE: this validates connection URL guards without opening a connection.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assertApplicationDatabase } = require('../db-pool');

test('application database accepts only the explicitly configured isolated Neon test URL in test mode', () => {
  const priorMode = process.env.ALSVID_TEST_MODE;
  const priorTestUrl = process.env.TEST_DATABASE_URL;
  const priorCloudProject = process.env.ALSVID_TEST_CLOUD_PROJECT;
  const priorCloudAck = process.env.ALSVID_TEST_CLOUD_ACK;
  const productionUrl = 'postgresql://user:pass@ep-shy-truth-b9laycln.c-7.eu-central-1.aws.neon.tech/ALSVID%20Production';
  const directProductionUrl = productionUrl.replace('ep-shy-truth-b9laycln.c-7.eu-central-1.aws.neon.tech', 'ep-shy-truth-b9laycln-knq.c-7.eu-central-1.aws.neon.tech');
  const isolatedUrl = 'postgresql://user:pass@ep-test-example.c-7.eu-central-1.aws.neon.tech/alsvid_test';
  try {
    process.env.ALSVID_TEST_MODE = '1';
    process.env.TEST_DATABASE_URL = isolatedUrl;
    assert.doesNotThrow(() => assertApplicationDatabase(isolatedUrl));
    assert.throws(() => assertApplicationDatabase(productionUrl), /refusing database fallback/);
    delete process.env.TEST_DATABASE_URL;
    assert.throws(() => assertApplicationDatabase(productionUrl), /refusing database fallback/);
    process.env.TEST_DATABASE_URL = isolatedUrl;
    const inheritedDatabaseName = 'postgresql://user:pass@ep-test-branch-b9laycln.c-7.eu-central-1.aws.neon.tech/ALSVID%20Production';
    process.env.TEST_DATABASE_URL = inheritedDatabaseName;
    assert.doesNotThrow(() => assertApplicationDatabase(inheritedDatabaseName));
    process.env.TEST_DATABASE_URL = productionUrl;
    assert.throws(() => assertApplicationDatabase(productionUrl), /isolated Neon database/);
    process.env.ALSVID_TEST_CLOUD_PROJECT = 'soft-cell-47048968';
    process.env.TEST_DATABASE_URL = productionUrl;
    assert.throws(() => assertApplicationDatabase(productionUrl), /isolated Neon database/);
    process.env.TEST_DATABASE_URL = directProductionUrl;
    assert.throws(() => assertApplicationDatabase(directProductionUrl), /isolated Neon database/);
    process.env.ALSVID_TEST_CLOUD_ACK = 'I_ACCEPT_WRITES_TO_ALSVID_PRODUCTION';
    process.env.TEST_DATABASE_URL = productionUrl;
    assert.doesNotThrow(() => assertApplicationDatabase(productionUrl));
    process.env.TEST_DATABASE_URL = directProductionUrl;
    assert.doesNotThrow(() => assertApplicationDatabase(directProductionUrl));
    for (const database of ['alsvid_test_codex_2', 'alsvid_test_bootstrap_20261202', 'alsvid_test_storefront_20261202']) {
      process.env.TEST_DATABASE_URL = productionUrl.replace('/ALSVID%20Production', `/${database}`);
      assert.doesNotThrow(() => assertApplicationDatabase(process.env.TEST_DATABASE_URL));
    }
    process.env.TEST_DATABASE_URL = productionUrl.replace('ep-shy-truth-b9laycln.c-7.eu-central-1.aws.neon.tech', 'ep-other-project.c-7.eu-central-1.aws.neon.tech');
    assert.doesNotThrow(() => assertApplicationDatabase(process.env.TEST_DATABASE_URL));
    process.env.TEST_DATABASE_URL = directProductionUrl.replace('ALSVID%20Production', 'other_db');
    assert.throws(() => assertApplicationDatabase(process.env.TEST_DATABASE_URL), /isolated Neon database/);
    process.env.TEST_DATABASE_URL = 'postgresql://user:pass@localhost/alsvid_test';
    assert.throws(() => assertApplicationDatabase(process.env.TEST_DATABASE_URL), /isolated Neon database/);
    process.env.TEST_DATABASE_URL = 'postgresql://user:pass@other.example/alsvid_test';
    assert.throws(() => assertApplicationDatabase(process.env.TEST_DATABASE_URL), /isolated Neon database/);
    process.env.TEST_DATABASE_URL = isolatedUrl;
    process.env.ALSVID_TEST_MODE = '0';
    assert.throws(() => assertApplicationDatabase(isolatedUrl), /Only the shared Neon ALSVID Production database is allowed/);
  } finally {
    if (priorMode === undefined) delete process.env.ALSVID_TEST_MODE;
    else process.env.ALSVID_TEST_MODE = priorMode;
    if (priorTestUrl === undefined) delete process.env.TEST_DATABASE_URL;
    else process.env.TEST_DATABASE_URL = priorTestUrl;
    if (priorCloudProject === undefined) delete process.env.ALSVID_TEST_CLOUD_PROJECT;
    else process.env.ALSVID_TEST_CLOUD_PROJECT = priorCloudProject;
    if (priorCloudAck === undefined) delete process.env.ALSVID_TEST_CLOUD_ACK;
    else process.env.ALSVID_TEST_CLOUD_ACK = priorCloudAck;
  }
});
