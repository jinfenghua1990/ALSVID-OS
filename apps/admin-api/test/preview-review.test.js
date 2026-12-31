'use strict';
// UNIT_TEST_NO_DATABASE
const test = require('node:test');
const assert = require('node:assert/strict');
const { createReview } = require('../preview-review');

test('preview review factory isolates signature domains by prefix', t => {
  const previous = process.env.ALSVID_PREVIEW_SECRET;
  process.env.ALSVID_PREVIEW_SECRET = 'preview-review-test-secret-0123456789abcdef';
  t.after(() => { if (previous === undefined) delete process.env.ALSVID_PREVIEW_SECRET; else process.env.ALSVID_PREVIEW_SECRET = previous; });

  const a = createReview('cms-home-review:');
  const b = createReview('shell-review:');
  const { session, exp } = a.newSession();
  const token = a.sign({ session, exp, type: 'preview', locale: 'de', device: 'mobile' });
  assert.equal(a.verify(token, 'preview').locale, 'de');
  assert.throws(() => b.verify(token, 'preview'), /预览凭证无效/);
  assert.throws(() => a.verify(token, 'rendered'), /预览凭证失效/);
  assert.equal(a.slots.length, 6);
  assert.equal(a.inSlots({ locale: 'zh', device: 'desktop' }), true);
  assert.equal(a.inSlots({ locale: 'fr', device: 'desktop' }), false);
});

test('preview review factory refuses to sign without a configured secret', t => {
  const previous = process.env.ALSVID_PREVIEW_SECRET;
  delete process.env.ALSVID_PREVIEW_SECRET;
  t.after(() => { if (previous !== undefined) process.env.ALSVID_PREVIEW_SECRET = previous; });
  const review = createReview('cms-home-review:');
  assert.equal(review.secretConfigured(), false);
  assert.throws(() => review.sign({ type: 'preview' }), error => error.statusCode === 503);
});
