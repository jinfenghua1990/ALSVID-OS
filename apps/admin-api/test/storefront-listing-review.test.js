'use strict';
process.env.ALSVID_PREVIEW_SECRET = 'unit-test-storefront-listing-review-secret-32-bytes';
const test = require('node:test');
const assert = require('node:assert/strict');
const review = require('../storefront-listing-review');

const listing = { id: 'listing-1', slug: 'bike', channel: 'website', published: {}, draft: { languages: { en: {} } }, revision: 7 };

test('listing review binds all six locale/device receipts to the same listing revision and actor', () => {
  const session = review.start(listing, 'admin-1', 'en');
  const receipts = session.slots.map(slot => review.rendered(review.read(slot.token), listing));
  assert.equal(review.approve(listing, 'admin-1', session.session, receipts).slots.length, 6);
  assert.throws(() => review.approve(listing, 'admin-2', session.session, receipts), /不匹配/);
  assert.throws(() => review.approve({ ...listing, revision: 8 }, 'admin-1', session.session, receipts), /不匹配/);
});

test('listing review rejects missing, duplicate and modified-draft receipts', () => {
  const session = review.start(listing, 'admin-1', 'en');
  const receipts = session.slots.map(slot => review.rendered(review.read(slot.token), listing));
  assert.throws(() => review.approve(listing, 'admin-1', session.session, receipts.slice(1)), /六项/);
  assert.throws(() => review.approve(listing, 'admin-1', session.session, [receipts[0], receipts[0], ...receipts.slice(2)]), /六种不同/);
  assert.throws(() => review.start({ ...listing, revision: 8 }, 'admin-1', 'en') && review.approve({ ...listing, revision: 8 }, 'admin-1', session.session, receipts), /不匹配/);
  assert.throws(() => review.start(listing, 'admin-1', 'fr'), /语言无效/);
});

test('first publication and historical recovery both bind the approved document revision', () => {
  const first={...listing,published:null,draft:{languages:{zh:{},en:{},de:{}}}};
  const initial=review.start(first,'admin-1','zh');
  assert.ok(initial.slots.every(slot=>slot.draft));
  const historic=review.start(listing,'admin-1','en',4);
  const receipts=historic.slots.map(slot=>review.rendered(review.read(slot.token),listing));
  assert.equal(review.approve(listing,'admin-1',historic.session,receipts,4).slots.length,6);
  assert.throws(()=>review.approve(listing,'admin-1',historic.session,receipts,5),/不匹配/);
});

test('review shows every language affected by a draft that will publish in full', () => {
  const published = { mediaIds: [], languages: { zh: {}, en: {}, de: {} } };
  const de = { design: { coreFieldCodes: ['weight', null, null, null] } };
  const en = { design: { coreFieldCodes: [null, 'road_legal', null, null] } };
  const changed = { ...listing, published, draft: { ...published, languages: { zh: {}, en, de } } };
  const session = review.start(changed, 'admin-1', 'de');
  assert.deepEqual([...new Set(session.slots.filter(slot => slot.draft).map(slot => slot.locale))], ['en', 'de']);
  const receipts = session.slots.map(slot => review.rendered(review.read(slot.token), changed));
  assert.equal(review.approve(changed, 'admin-1', session.session, receipts).slots.length, 6);

  const sharedChange = { ...changed, draft: { ...changed.draft, mediaIds: ['new-cover'] } };
  assert.ok(review.start(sharedChange, 'admin-1', 'de').slots.every(slot => slot.draft));
  assert.throws(() => review.approve(sharedChange, 'admin-1', session.session, receipts), /重新预览/);
});
