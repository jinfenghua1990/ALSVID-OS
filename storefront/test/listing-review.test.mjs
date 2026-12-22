import test from 'node:test';
import assert from 'node:assert/strict';
import { buildListingReviewProduct } from '../src/lib/listing-review.ts';

test('buildListingReviewProduct uses signed reviewToken image URLs for drafts and preserves kind', () => {
  const result = buildListingReviewProduct({
    locale: 'zh',
    reviewToken: 'tok/123',
    kind: 'part',
    liveProduct: null,
    listingReview: {
      listingId: 'list-1',
      productId: 'prod-1',
      slug: 'cup-holder',
      revision: 2,
      locale: 'zh',
      device: 'desktop',
      draft: true,
      receipt: 'rec-1',
      session: 'sess-1',
      document: {
        model: 'CH-1',
        mediaIds: ['img-1'],
        languages: {
          zh: {
            title: '杯架',
            description: '铝合金杯架',
            detailBlocks: [{ type: 'image', imageId: 'img-2' }],
          },
        },
      },
    },
  });

  assert.equal(result.kind, 'part');
  assert.equal(result.slug, 'cup-holder');
  assert.equal(result.images[0].url, '/api/catalog/products/prod-1/images/img-1?reviewToken=tok%2F123');
  assert.equal(result.detailBlocks?.[0].url, '/api/catalog/products/prod-1/images/img-2?reviewToken=tok%2F123');
});

test('buildListingReviewProduct falls back to live URLs or cms-media when not a draft', () => {
  const result = buildListingReviewProduct({
    locale: 'de',
    reviewToken: 'tok-live',
    kind: 'vehicle',
    liveProduct: {
      id: 'a1',
      productId: 'prod-2',
      slug: 'a1-ultra',
      kind: 'vehicle',
      model: 'A1',
      title: 'A1',
      description: 'desc',
      languages: ['de'],
      images: [{ id: 'img-live', url: '/api/public/cms-media/img-live' }],
      prices: [{ currency: 'EUR', unitPrice: '2999.00' }],
      specifications: [],
    },
    listingReview: {
      listingId: 'list-2',
      productId: 'prod-2',
      slug: 'a1-ultra',
      revision: 5,
      locale: 'de',
      device: 'mobile',
      draft: false,
      receipt: 'rec-2',
      session: 'sess-2',
      document: {
        model: 'A1',
        mediaIds: ['img-live', 'img-other'],
        languages: {
          de: {
            title: 'A1 Ultra',
            description: 'Carbon E-Bike',
            specifications: [],
            design: { purchaseLayout: 'wide-gallery', coreLayout: 'cards', flatShowcaseVisible: true, flatShowcaseLayout: 'flat-compact' },
          },
        },
      },
    },
  });

  assert.equal(result.kind, 'vehicle');
  assert.equal(result.images[0].url, '/api/public/cms-media/img-live');
  assert.equal(result.images[1].url, '/api/public/cms-media/img-other');
  assert.equal(result.prices[0].unitPrice, '2999.00');
  assert.equal(result.design?.purchaseLayout, 'wide-gallery');
  assert.equal(result.design?.coreLayout, 'cards');
  assert.equal(result.design?.flatShowcaseVisible, true);
  assert.equal(result.design?.flatShowcaseLayout, 'flat-compact');
});
