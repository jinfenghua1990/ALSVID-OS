import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const readSrc = (rel) => fs.readFileSync(path.join(process.cwd(), 'src', rel), 'utf8');

test('home folding steps in the static snapshot get click handlers', () => {
  const hydrator = readSrc('components/snapshot-folding-steps.tsx');
  assert.ok(hydrator.includes('button[class*="_fold-step"]'));
  assert.ok(hydrator.includes("addEventListener('click'"));
  assert.ok(hydrator.includes('aria-pressed'));
  const home = readSrc('app/[locale]/page.tsx');
  assert.ok(home.includes('<SnapshotFoldingSteps locale={locale} />'));
});

test('brand page exposes design and tech anchors in the CMS layout', () => {
  const brand = readSrc('app/[locale]/brand/page.tsx');
  assert.ok(brand.includes("sectionAnchors={review ? undefined : { features: 'design' }}"));
  assert.ok(brand.includes('<BrandTechSection locale={lang} />'));
  const view = readSrc('app/[locale]/brand/brand-view.tsx');
  assert.ok(view.includes('id="tech"') && view.includes('id="design"'));
  const blocks = readSrc('components/cms-blocks.tsx');
  assert.ok(blocks.includes('id={anchorId(block.componentKey)}'));
});

test('header has a search entry on desktop and in the mobile menu', () => {
  const header = readSrc('components/site-header.tsx');
  assert.ok(header.includes('site-header__search-link'));
  assert.ok(header.includes('href={`/${locale}/search`}'));
  assert.ok(header.includes("{ label: t.search, href: `/${locale}/search` }"));
});

test('colour selection does not reset the gallery position', () => {
  const gallery = readSrc('components/product-gallery.tsx');
  assert.ok(!gallery.includes('setActive(0)'), 'gallery must not jump back to the first image');
  assert.ok(gallery.includes('variantKey'));
  assert.ok(gallery.includes('Math.min(index,length-1)'));
  const cart = readSrc('components/cart-actions.tsx');
  assert.ok(cart.includes('variant-color-note'), 'colour/image mismatch is labelled in the presentation layer');
});

test('request bag thumbnails and zoom image load eagerly at display size', () => {
  const drawer = readSrc('components/cart-drawer.tsx');
  assert.ok(drawer.includes('sizes="88px"') && drawer.includes('loading="eager"'));
  const gallery = readSrc('components/product-gallery.tsx');
  assert.ok(gallery.includes('zoomArmed'), 'zoom image preloads on hover/focus intent');
  assert.ok(gallery.includes('sizes="96px" loading="eager"'), 'thumbs load eagerly');
});

test('comparison anchor clears the sticky catalog chrome', () => {
  const css = readSrc('app/globals.css');
  assert.ok(css.includes('.catalog .model-comparison{scroll-margin-top:calc(var(--catalog-announcement-height'));
  assert.ok(css.includes('[id="design"],[id="tech"]{scroll-margin-top:110px}'));
});

test('request bag wording no longer promises a checkout', () => {
  for (const rel of ['components/cart-drawer.tsx', 'components/cart-actions.tsx']) {
    const src = readSrc(rel);
    assert.ok(!src.includes('Zur Kasse'), rel);
    assert.ok(!src.includes('Continue to checkout'), rel);
    assert.ok(!src.includes('前往结算'), rel);
  }
  assert.ok(readSrc('components/cart-drawer.tsx').includes('Anfrage fortsetzen'));
  assert.ok(readSrc('components/cart-actions.tsx').includes('Anfrage fortsetzen'));
});

test('mobile: gallery swipe, lightbox fit, comparison hint, full-width menus', () => {
  const gallery = readSrc('components/product-gallery.tsx');
  assert.ok(gallery.includes('onTouchStart') && gallery.includes('onTouchEnd'));
  const css = readSrc('app/globals.css');
  assert.ok(css.includes('.gallery-dialog-inner>img{width:100%;height:min(84dvh,900px);object-fit:contain}'));
  assert.ok(css.includes('@media(max-width:900px){.alsvid-cart-drawer{width:100vw'));
  assert.ok(css.includes('[id]{scroll-margin-top:118px}'));
  assert.ok(css.includes('.model-comparison__swipe-hint{display:block'));
  assert.ok(css.includes('.site-header .mobile-menu[open]>.site-nav{left:0;right:0;width:auto'));
  assert.ok(css.includes('.gallery-enlarge{width:44px;height:44px}'));
  const comparison = readSrc('components/model-comparison.tsx');
  assert.ok(comparison.includes('model-comparison__swipe-hint'));
  const nav = readSrc('components/product-page-nav.tsx');
  for (const path of ['/e-bikes', '/dealers', '/brand', '/services', '/test-ride', '/search', '/account']) {
    assert.ok(nav.includes(path), path);
  }
});

test('mobile: drawer quantity/remove and continue does not silently add', () => {
  const drawer = readSrc('components/cart-drawer.tsx');
  assert.ok(drawer.includes('updateRow(row,row.quantity-1)'));
  assert.ok(drawer.includes('updateRow(row,row.quantity+1)'));
  assert.ok(drawer.includes('updateRow(row,0)'));
  assert.ok(drawer.includes('button--secondary'));
  const cart = readSrc('components/cart-actions.tsx');
  assert.ok(cart.includes('alreadyInBag'));
  assert.ok(cart.includes('if(!(direct&&alreadyInBag))'));
});

test('inquiry form: optional note, phone/postal validation, clean success page', () => {
  const cart = readSrc('components/cart-actions.tsx');
  assert.ok(cart.includes('noteLabel'));
  assert.ok(cart.includes('t.phoneInvalid') && cart.includes('t.postalInvalid'));
  assert.ok(cart.includes("step !== 3 && items.length > 0"));
  assert.ok(cart.includes('Anmelden, um die Anfrage zuzuordnen'));
  const api = fs.readFileSync(path.join(process.cwd(), '../admin-api/storefront-orders.js'), 'utf8');
  assert.ok(api.includes('delivery.note=input.delivery.note.trim()'));
});
