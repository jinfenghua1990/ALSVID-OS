'use strict';
// UNIT_TEST_NO_DATABASE
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Fastify = require('fastify');
const { registerAssetLibraryRoutes, publicRangeHeader } = require('../asset-library');

test('publicRangeHeader only forwards valid single ranges', () => {
  const req = headers => ({ headers });
  assert.equal(publicRangeHeader(req({ range: 'bytes=0-99' })), 'bytes=0-99');
  assert.equal(publicRangeHeader(req({ range: 'bytes=100-' })), 'bytes=100-');
  assert.equal(publicRangeHeader(req({ range: 'bytes=-500' })), 'bytes=-500');
  assert.equal(publicRangeHeader(req({ range: 'bytes=0-99,200-299' })), undefined);
  assert.equal(publicRangeHeader(req({ range: 'bytes=99-0' })), undefined);
  assert.equal(publicRangeHeader(req({ range: 'items=0-99' })), undefined);
  assert.equal(publicRangeHeader(req({ range: 'bytes=0-99', 'if-range': '"etag"' })), undefined);
  assert.equal(publicRangeHeader(req({})), undefined);
});

test('public home-media returns 206 with Content-Range when store serves a range', async t => {
  const app = Fastify(); t.after(() => app.close());
  const calls = [];
  registerAssetLibraryRoutes(app, {
    publicHomeFile: async (id, range) => {
      calls.push([id, range]);
      if (range === 'bytes=999999-') { const e = new Error('invalid'); e.name = 'InvalidRange'; throw e; }
      return range
        ? { asset: { contentType: 'video/mp4' }, object: { Body: Buffer.from('0123456789'), ContentLength: 10, ContentRange: 'bytes 0-9/1000' } }
        : { asset: { contentType: 'video/mp4' }, object: { Body: Buffer.from('full'), ContentLength: 4 } };
    },
  });
  const id = '0190f000-0000-7000-8000-000000000001';
  const ranged = await app.inject({ url: `/api/public/home-media/${id}`, headers: { range: 'bytes=0-9' } });
  assert.equal(ranged.statusCode, 206);
  assert.equal(ranged.headers['content-range'], 'bytes 0-9/1000');
  assert.equal(ranged.headers['accept-ranges'], 'bytes');
  assert.equal(ranged.headers['content-length'], '10');
  assert.equal(ranged.body, '0123456789');
  const full = await app.inject(`/api/public/home-media/${id}`);
  assert.equal(full.statusCode, 200);
  assert.equal(full.headers['accept-ranges'], 'bytes');
  const invalid = await app.inject({ url: `/api/public/home-media/${id}`, headers: { range: 'bytes=999999-' } });
  assert.equal(invalid.statusCode, 416);
  assert.deepEqual(calls.map(c => c[1]), ['bytes=0-9', undefined, 'bytes=999999-']);
});
