import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const globals = read('src/app/globals.css');
const detail = read('src/app/[locale]/e-bikes/[slug]/page.tsx');
const sticky = read('src/components/sticky-purchase-bar.tsx');
const gallery = read('src/components/product-gallery.tsx');
const video = read('src/components/showcase-video.tsx');
const showcase = read('src/components/model-showcase.tsx');
const cartActions = read('src/components/cart-actions.tsx');

test('detail: gallery-dominant layout, sticky gallery, counter', () => {
  assert.match(globals, /\.product-p01 \.product-layout\{[^}]*grid-template-columns:minmax\(0,1\.6fr\)/);
  assert.match(globals, /\.product-p01 \.product-gallery\{position:sticky/);
  assert.match(gallery, /product-gallery__counter/);
  // 颜色呈现与询价链路原样保留
  assert.match(detail, /presentOffers\(product\.slug/);
  assert.match(read('src/components/product-purchase-section.tsx'), /data-module-id="ALSVID-P01"/);
});

test('detail: sticky inquiry bar reveals after purchase section, capsule CTA', () => {
  assert.match(detail, /<StickyPurchaseBar[^>]*revealAfterId=\{showPurchase \? 'product-purchase'/);
  assert.match(sticky, /IntersectionObserver/);
  assert.match(sticky, /alsvid:purchase-now/);
  // 询价口径，不冒充在线下单
  assert.match(sticky, /Anfrage hinzufügen/);
  assert.doesNotMatch(sticky, /Jetzt bestellen|Order now/);
  assert.match(globals, /\.sticky-purchase-bar\{position:fixed/);
  assert.match(globals, /\.sticky-purchase-bar button\{[^}]*border-radius:999px;background:var\(--action\)/);
});

test('detail: color cards and big-number core specs, no invented values', () => {
  assert.match(globals, /\.variant-option\.selected \.variant-option__label::after\{content:"✓"/);
  assert.match(globals, /\.product-core-band\{[^}]*background:#0d0f0c/);
  assert.match(globals, /\.product-core-specs dd\{font-size:clamp\(34px,4\.4vw,64px\)/);
  // 参数仍只读主档 performanceSpecs
  assert.match(detail, /pickCoreSpecs\(specifications\)/);
  assert.match(detail, /package_weight/);
});

test('block 1 fixes: L1 Pro purple ALSVID image, hero placeholder, video pause toggle', () => {
  const l1ProImage = '/api/public/model-media/01a2d430-0828-7ae6-bfba-bd2b6c7e3c5c';
  const cards = read('src/components/collection-cards.tsx');
  for (const source of [showcase, cards, gallery]) {
    assert.ok(source.includes(l1ProImage));
    assert.doesNotMatch(source, /hero-black|hero-purple/);
  }
  assert.doesNotMatch(showcase + globals, /showcase-model-card--dark/);
  // 目录图加载失败时切兜底图，不留破图图标
  assert.match(gallery, /markFailed\(current\.url\)/);
  assert.match(cards, /setFailedSrcs/);
  assert.match(showcase, /placeholder="blur" blurDataURL=/);
  assert.match(video, /showcase-video__toggle/);
  assert.match(video, /manualPause/);
  assert.match(showcase, /pauseLabel=\{t\.videoPause\}/);
});

test('retest fixes: sticky truly adds to request, quantity synced', () => {
  // 粘性栏「加入询价」走 mode add 开抽屉，不直达 checkout
  assert.match(sticky, /mode:'add'/);
  assert.match(cartActions, /add\(detail\.mode!=='add'\)/);
  // 数量与主区一致：总价 + 数量同步到粘性栏
  assert.match(cartActions, /quantity:validQuantity\?quantity:1/);
  assert.match(sticky, /sticky-purchase-bar__qty/);
});

test('retest fixes: color card width, check clearance, wrapping', () => {
  assert.match(globals, /\.purchase-controls:not\(\.purchase-controls--compact\) \.variant-option\{flex:1 1 168px/);
  assert.match(globals, /\.purchase-controls:not\(\.purchase-controls--compact\) \.variant-option__label\{width:100%;min-width:0;box-sizing:border-box;padding:14px 46px 14px 18px\}/);
  assert.match(globals, /\.variant-option__label strong\{min-width:0;overflow-wrap:anywhere/);
});

test('retest fixes: gallery preloads next, zoom counter', () => {
  assert.match(gallery, /product-gallery__preload/);
  assert.match(gallery, /nextImage/);
  assert.match(gallery, /product-gallery__counter--dialog/);
  assert.match(globals, /\.product-gallery__counter--dialog\{/);
});

test('retest fixes: no horizontal overflow on detail page', () => {
  assert.match(globals, /\.product-page\{overflow-x:clip\}/);
  assert.match(globals, /\.product-core-band\{width:auto;max-width:none;margin-inline:calc\(-1 \* clamp\(16px,4vw,56px\)\)\}/);
});

test('retest fixes: core band battery dedupe, baseline, zero package weight hidden', () => {
  assert.match(detail, /dedupeCoreSpecs/);
  assert.match(detail, /coreSpecFamily/);
  assert.match(detail, /isZeroPackageWeight/);
  assert.match(globals, /\.product-core-specs dt\{line-height:1\.4;min-height:2\.8em/);
  assert.match(globals, /\.product-core-specs dd\{margin-top:auto\}/);
});

test('mobile product nav popover has usable width, links not squeezed', () => {
  // 定位父级是窄 details 按钮，left+right+width:auto 只剩按钮宽，文字溢出成一列。
  assert.match(globals, /\.product-nav-popover\{left:0;right:auto;width:min\(340px,calc\(100vw - 24px\)\)/);
  assert.match(globals, /\.product-nav-purchase \.product-nav-popover\{left:auto;right:0;width:min\(260px,calc\(100vw - 24px\)\)\}/);
});
