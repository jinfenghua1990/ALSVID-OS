'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const review = require('../cms-home-review');

test('homepage release requires six distinct receipts bound to the page revision and administrator', t => {
  const previous = process.env.ALSVID_PREVIEW_SECRET;
  process.env.ALSVID_PREVIEW_SECRET = 'unit-test-secret-that-is-longer-than-32-bytes';
  t.after(() => { if (previous === undefined) delete process.env.ALSVID_PREVIEW_SECRET; else process.env.ALSVID_PREVIEW_SECRET = previous; });

  const page = { id: 'home-1', pageType: 'home', path: '/', locale: 'de', revision: 7, draft: { blocks: [{ id: 'hero' }] } };
  const session = review.start(page, 'admin-1');
  assert.equal(session.slots.length, 6);
  assert.deepEqual(session.slots.map(slot => slot.draft), [false, false, false, false, true, true]);
  const receipts = session.slots.map(slot => review.rendered(review.read(slot.token), page));
  assert.equal(review.approve(page, 'admin-1', session.session, receipts).slots.length, 6);

  assert.throws(() => review.approve(page, 'admin-2', session.session, receipts), /不匹配/);
  assert.throws(() => review.approve(page, 'admin-1', session.session, [receipts[0], receipts[0], ...receipts.slice(2)]), /六种不同预览/);
  assert.throws(() => review.rendered(review.read(session.slots[0].token), { ...page, revision: 8 }), /草稿已修改/);
  assert.throws(() => review.requireReviewedRelease(page, null, {}), /须由管理员发布/);
});

test('custom content pages bind review receipts to their own path and require review before release', t => {
  const prior = process.env.ALSVID_PREVIEW_SECRET;
  process.env.ALSVID_PREVIEW_SECRET = 'unit-test-secret-that-is-longer-than-32-bytes';
  t.after(() => { if (prior === undefined) delete process.env.ALSVID_PREVIEW_SECRET; else process.env.ALSVID_PREVIEW_SECRET = prior; });
  const page = { id: 'page-1', pageType: 'custom', path: '/services', locale: 'en', revision: 3, draft: { blocks: [{ id: 'faq' }] } };
  const session = review.start(page, 'admin-1');
  const receipts = session.slots.map(slot => review.rendered(review.read(slot.token), page));
  assert.equal(review.approve(page, 'admin-1', session.session, receipts).slots.length, 6);
  assert.throws(() => review.requireReviewedRelease(page, null, { approved: true }), /须由管理员发布/);
  assert.throws(() => review.rendered(review.read(session.slots[0].token), { ...page, path: '/brand' }), /草稿已修改/);
});
