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

test('listing review previews every language that will publish a new component style', () => {
  const edited = {
    ...listing,
    draft: { languages: { en: { design: { purchaseLayout: 'wide-gallery' } }, de: { design: { coreLayout: 'cards' } } } },
  };
  const session = review.start(edited, 'admin-1', 'en');
  for (const slot of session.slots) {
    const draft = slot.locale === 'en' || slot.locale === 'de';
    assert.equal(slot.draft, draft);
    assert.equal(review.read(slot.token).draft, draft);
  }
});
