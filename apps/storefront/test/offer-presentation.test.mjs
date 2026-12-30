import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  A1_ULTRA_SLUG,
  L1_PRO_SLUG,
  colorSwatch,
  displayColorCode,
  humanColor,
  mapOfferColors,
  presentOffers,
} from '../src/lib/offer-presentation.ts';
import { humanizeColorCode } from '../src/lib/seo.ts';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const offer = (sku, color, extra = {}) => ({ sku, spec: 'ULT', color, currency: 'EUR', unitPrice: '2999.00', ...extra });

test('A1 Ultra: GRY presents as grey-purple, GRN green SKU is hidden, inquiry SKU unchanged', () => {
  const presented = presentOffers(A1_ULTRA_SLUG, [
    offer('A1-ULT-GRY-EUR', 'GRY'),
    offer('A1-ULT-GRN-EUR', 'GRN', { unitPrice: '0.00' }),
  ]);
  assert.equal(presented.length, 1);
  assert.equal(presented[0].sku, 'A1-ULT-GRY-EUR');
  assert.equal(presented[0].unitPrice, '2999.00');
  assert.equal(presented[0].color, 'GREY_PURPLE');
  assert.equal(humanColor(presented[0].color, 'de'), 'Grauviolett');
  assert.equal(humanColor(presented[0].color, 'en'), 'Grey-purple');
  assert.equal(humanColor(presented[0].color, 'zh'), '灰紫色');
  assert.equal(colorSwatch(presented[0].color), '#5d576b');
  assert.equal(humanizeColorCode(presented[0].color, 'de'), 'Grauviolett');
});

test('A1 Ultra: GRN stays hidden even if it later gets a price', () => {
  const presented = presentOffers(A1_ULTRA_SLUG, [
    offer('A1-ULT-GRN-EUR', 'GRN'),
    offer('A1-ULT-GRY-EUR', 'GRY'),
  ]);
  assert.deepEqual(presented.map(o => o.sku), ['A1-ULT-GRY-EUR']);
});

test('L1 Pro: GRY presents as purple with deep-purple swatch, SKU unchanged', () => {
  const presented = presentOffers(L1_PRO_SLUG, [offer('L1-PRO-GRY-EUR', 'GRY', { spec: 'PRO' })]);
  assert.equal(presented.length, 1);
  assert.equal(presented[0].sku, 'L1-PRO-GRY-EUR');
  assert.equal(presented[0].color, 'PUR');
  assert.equal(humanColor(presented[0].color, 'de'), 'Violett');
  assert.equal(humanColor(presented[0].color, 'zh'), '紫色');
  assert.equal(colorSwatch(presented[0].color), '#5e3a52');
});

test('other models and future real colours are not remapped or hidden', () => {
  assert.equal(displayColorCode('carbon-e-bike-klapprad-a1', 'GRY'), 'GRY');
  assert.equal(displayColorCode(A1_ULTRA_SLUG, 'BLK'), 'BLK');
  assert.equal(displayColorCode(L1_PRO_SLUG, 'BLK'), 'BLK');
  const presented = presentOffers('carbon-e-bike-klapprad-l1', [
    offer('L1-STD-GRY-EUR', 'GRY', { spec: 'STD' }),
    offer('L1-STD-GRN-EUR', 'GRN', { spec: 'STD' }),
  ]);
  assert.deepEqual(presented.map(o => o.color), ['GRY', 'GRN']);
});

test('cart-bag colour mapping does not dedupe or hide, so the original SKU still resolves', () => {
  const mapped = mapOfferColors(A1_ULTRA_SLUG, [
    offer('A1-ULT-GRY-EUR', 'GRY'),
    offer('A1-ULT-GRN-EUR', 'GRN'),
  ]);
  assert.deepEqual(mapped.map(o => [o.sku, o.color]), [
    ['A1-ULT-GRY-EUR', 'GREY_PURPLE'],
    ['A1-ULT-GRN-EUR', 'GRN'],
  ]);
});

test('presentation is wired into detail, listing, flat showcase, cart and drawer', () => {
  assert.match(read('../src/app/[locale]/e-bikes/[slug]/page.tsx'), /presentOffers\(product\.slug/);
  assert.match(read('../src/components/product-purchase-section.tsx'), /productSlug=\{product\.slug\}/);
  assert.match(read('../src/components/product-flat-showcase.tsx'), /productSlug=\{product\.slug\}/);
  assert.match(read('../src/components/collection-cards.tsx'), /productSlug=\{product\.slug\}/);
  const cart = read('../src/components/cart-actions.tsx');
  assert.match(cart, /presentOffers\(productSlug, rawOffers\)/);
  assert.match(cart, /mapOfferColors\(product\?\.slug/);
  // 询价提交仍按原 SKU 回查新鲜价格/库存，不受呈现映射影响。
  assert.match(cart, /offer\.sku===selectedOffer\.sku/);
  assert.match(read('../src/components/cart-drawer.tsx'), /displayColorCode\(record\?\.product\?\.slug,offer\.color\)/);
});
