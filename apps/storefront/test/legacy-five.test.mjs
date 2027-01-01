import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const api = read('src/lib/alsvid-api.ts');
const search = read('src/app/[locale]/search/page.tsx');
const cards = read('src/components/collection-cards.tsx');

test('data layer distinguishes API failure from not-found', () => {
  assert.match(api, /export type ApiResult<T> = \{ data: T \| null; available: boolean; notFound: boolean \}/);
  assert.match(api, /response\.status === 404\) return \{ data: null, available: true, notFound: true \}/);
  assert.match(api, /getProductResult/);
  assert.match(api, /getCmsPageResult/);
  for (const page of ['src/app/[locale]/e-bikes/[slug]/page.tsx', 'src/app/[locale]/products/[slug]/page.tsx', 'src/app/[locale]/[...slug]/page.tsx', 'src/app/[locale]/legal/[slug]/page.tsx']) {
    assert.match(read(page), /!.*\.available.*throw new Error/, page);
  }
});

test('search uses one server call and shows real total', () => {
  assert.match(api, /searchCmsPages/);
  assert.match(search, /searchCmsPages\(locale, query\)/);
  assert.doesNotMatch(search, /searchCmsPage\(|siteSearchBatches/);
  assert.match(search, /productResult\.total \?\? productResult\.items\.length/);
});

test('collection cards lazy-load purchase data near viewport with shared cache', () => {
  assert.match(cards, /IntersectionObserver/);
  assert.match(cards, /rootMargin:'600px 0px'/);
  assert.match(cards, /purchaseCache/);
  assert.doesNotMatch(cards, /useEffect\(\(\)=>\{if\(productType==='vehicle'\)void loadPurchase\(\)\}/);
});
