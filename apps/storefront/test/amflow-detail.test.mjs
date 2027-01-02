import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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
  // L1 Pro 素材库同图素材 01a2d430-... 线上 404「素材不存在」，改随仓库
  // 发布 hero-purple-alsvid.webp（路由出图）；三处必须同图，且禁止回归
  // 破素材 id 与 Q.ik 字样的 hero-black.webp / hero-purple.webp。
  const l1ProImage = '/products/l1-pro/hero-purple-alsvid.webp';
  const cards = read('src/components/collection-cards.tsx');
  for (const source of [showcase, cards, gallery]) {
    assert.ok(source.includes(l1ProImage));
    assert.doesNotMatch(source, /01a2d430-0828-7ae6-bfba-bd2b6c7e3c5c/);
    assert.doesNotMatch(source, /\/products\/l1-pro\/hero-(black|purple)\.webp/);
  }
  // 内嵌原图字节锁定：解码后必须是那张 X5 紫 ALSVID WebP（md5 固定），
  // 路由必须以 image/webp 出图，避免换图/截断后静默破图。
  const imageData = read('src/app/products/l1-pro/hero-purple-alsvid.webp/image-data.ts');
  const base64 = [...imageData.matchAll(/'([A-Za-z0-9+/=]{40,})'/g)].map((m) => m[1]).join('');
  const bytes = Buffer.from(base64, 'base64');
  assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
  assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
  assert.equal(createHash('md5').update(bytes).digest('hex'), '4f7b173099b593e10876c5b4dcda0d88');
  const imageRoute = read('src/app/products/l1-pro/hero-purple-alsvid.webp/route.ts');
  assert.match(imageRoute, /'Content-Type': 'image\/webp'/);
  assert.match(imageRoute, /status: 304/);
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
