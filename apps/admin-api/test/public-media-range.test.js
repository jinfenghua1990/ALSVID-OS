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

test('public home-media sends long cache + ETag and answers 304 to If-None-Match', async t => {
  const app = Fastify(); t.after(() => app.close());
  registerAssetLibraryRoutes(app, {
    publicHomeFile: async () => ({
      asset: { contentType: 'image/jpeg' },
      object: { Body: Buffer.from('jpeg-bytes'), ContentLength: 10, ETag: '"abc123"' },
    }),
  });
  const id = '0190f000-0000-7000-8000-000000000001';
  const first = await app.inject(`/api/public/home-media/${id}`);
  assert.equal(first.statusCode, 200);
  assert.equal(first.headers['cache-control'], 'public, max-age=86400, stale-while-revalidate=604800');
  assert.equal(first.headers.etag, '"abc123"');
  const revalidated = await app.inject({ url: `/api/public/home-media/${id}`, headers: { 'if-none-match': '"abc123"' } });
  assert.equal(revalidated.statusCode, 304);
  assert.equal(revalidated.body, '');
  const changed = await app.inject({ url: `/api/public/home-media/${id}`, headers: { 'if-none-match': '"other"' } });
  assert.equal(changed.statusCode, 200);
  assert.equal(changed.body, 'jpeg-bytes');
});

test('public model-media serves public/published model images by asset id', async t => {
  const app = Fastify(); t.after(() => app.close());
  const calls = [];
  registerAssetLibraryRoutes(app, {
    publicModelFile: async (id, range) => {
      calls.push([id, range]);
      if (id.endsWith('999')) { const e = new Error('素材不存在'); e.statusCode = 404; throw e; }
      return { asset: { contentType: 'image/webp' }, object: { Body: Buffer.from('webp-bytes'), ContentLength: 10, ETag: '"model1"' } };
    },
  });
  const id = '01a2d42f-1586-726b-bb9f-c90a0de73ceb';
  const ok = await app.inject(`/api/public/model-media/${id}`);
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.headers['content-type'], 'image/webp');
  assert.equal(ok.body, 'webp-bytes');
  const missing = await app.inject('/api/public/model-media/01a2d42f-1586-726b-bb9f-c90a0de73999');
  assert.equal(missing.statusCode, 404);
  assert.deepEqual(calls.map(c => c[0]), [id, '01a2d42f-1586-726b-bb9f-c90a0de73999']);
});
