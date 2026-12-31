'use strict';
// UNIT_TEST_NO_DATABASE
const test = require('node:test');
const assert = require('node:assert/strict');
const { CONTENT_TYPES, checkUpload } = require('../media-types');
const { adapterError, requestJson } = require('../adapters/_http');
const { fetchJson } = require('../adapters/traffic/_http');

test('checkUpload preserves type table, size limits and messages', () => {
  assert.equal(checkUpload('image/png', Buffer.from('x')).kind, 'image');
  assert.equal(CONTENT_TYPES['video/mp4'].max, 30 * 1024 * 1024);
  assert.throws(() => checkUpload('text/html', Buffer.from('x')), /不支持的文件类型/);
  assert.throws(() => checkUpload('image/png', Buffer.alloc(0)), /请选择有效的素材文件/);
  assert.throws(() => checkUpload('image/png', Buffer.alloc(10 * 1024 * 1024 + 1)), /文件不能超过 10 MB/);
  assert.throws(() => checkUpload('image/svg+xml', Buffer.from('<svg/>')), /不支持的文件类型/);
  assert.equal(checkUpload('image/svg+xml', Buffer.from('<svg/>'), { trustedHomeSvg: true }).max, 1024 * 1024);
});

test('shared adapter http parses json and keeps error shape', async () => {
  const fake = async () => ({ ok: true, status: 200, text: async () => '{"a":1}' });
  assert.deepEqual((await requestJson('https://example.invalid', {}, fake)).data, { a: 1 });
  assert.deepEqual((await fetchJson('https://example.invalid', {}, fake)).data, { a: 1 });
  assert.equal(adapterError('x').statusCode, 502);
  await assert.rejects(() => requestJson('https://example.invalid', {}, null), error => error.statusCode === 503);
});
