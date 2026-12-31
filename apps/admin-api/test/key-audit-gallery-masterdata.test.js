'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DEEP_PARAMS, isParamFilled, paramCompleteness } = require('../master-data-params');
const { validateProductSpecs } = require('../product-specs');
const { assertWebsiteListingMedia } = require('../listing-media-release');

const numParam = DEEP_PARAMS.find(p => p.type === 'number');
const textParam = DEEP_PARAMS.find(p => p.type !== 'number');

test('isParamFilled rejects placeholders, zero and negatives', () => {
  for (const v of ['', ' ', '0', '0.0', '00', '-0', '-5', '待录入', '待补充', '—', '-', 'n/a', 'false', false, null, undefined, {}, ['x']]) {
    assert.equal(isParamFilled(v, numParam), false, JSON.stringify(v));
  }
  assert.equal(isParamFilled('36', numParam), true);
  assert.equal(isParamFilled(36, numParam), true);
  assert.equal(isParamFilled('abc', numParam), false);
  assert.equal(isParamFilled('禧玛诺', textParam), true);
  assert.equal(isParamFilled(true, textParam), true);
  const c = paramCompleteness({ [numParam.code]: '0', [textParam.code]: '待录入' });
  assert.equal(c.filled, 0);
});

test('validateProductSpecs checks deep params and required numbers', () => {
  assert.throws(() => validateProductSpecs({ [numParam.code]: '-3' }, [], 'EBI'), /实测值/);
  assert.throws(() => validateProductSpecs({ [numParam.code]: '待录入' }, [], 'EBI'), /实测值/);
  validateProductSpecs({ [numParam.code]: '12.5' }, [], 'EBI');
  const field = { code: 'x_weight', enabled: true, level: 'product', templates: ['EBI'], required: true, type: 'number' };
  assert.throws(() => validateProductSpecs({ x_weight: '0' }, [field], 'EBI'), /必填/);
});

test('vehicle publish requires gallery media, accessory does not', async () => {
  const client = { query: async () => ({ rows: [] }) };
  const storage = { head: async () => ({ size: 100 }) };
  await assert.rejects(
    assertWebsiteListingMedia(client, 'p1', { mediaIds: [], languages: {} }, storage, { requireGallery: true }),
    /主图图集/);
  await assertWebsiteListingMedia(client, 'p1', { mediaIds: [], languages: {} }, storage, {});
});

test('mediaIds cap allows 16 detail images and offers are hero-first', () => {
  const catalog = fs.readFileSync(path.join(__dirname, '..', 'catalog.js'), 'utf8');
  assert.match(catalog, /mediaIds\.length > 24/);
  assert.match(catalog, /ORDER BY \(al\.role='hero'\) DESC,al\.sort_order/);
});

test('frontend and backend deep param lists stay in sync', () => {
  const front = fs.readFileSync(path.join(__dirname, '..', '..', 'admin-web', 'src', 'master-data-params.js'), 'utf8');
  for (const p of DEEP_PARAMS) assert.ok(front.includes(`'${p.code}'`), p.code);
});
