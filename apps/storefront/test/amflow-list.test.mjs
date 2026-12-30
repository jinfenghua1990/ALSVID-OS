import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const globals = read('src/app/globals.css');
const cards = read('src/components/collection-cards.tsx');
const comparison = read('src/components/model-comparison.tsx');
const listing = read('src/app/[locale]/e-bikes/page.tsx');
const drawer = read('src/components/cart-drawer.tsx');
const cms = read('src/components/cms-blocks.tsx');

test('list: big product tiles, hover zoom, compared ring, image counter', () => {
  assert.match(globals, /\.collection-card\{background:var\(--tile\);border-radius:24px/);
  assert.match(globals, /\.collection-image\{aspect-ratio:4\/3;border-radius:18px/);
  assert.match(globals, /\.collection-card:hover \.collection-image img\{transform:scale\(1\.045\)\}/);
  assert.match(globals, /\.collection-card\.is-compared\{box-shadow:inset 0 0 0 2px var\(--ink\)/);
  assert.match(cards, /collection-counter/);
  // 询价链路与详情锚点不变
  assert.match(cards, /#product-purchase/);
  assert.match(cards, /<CartActions/);
});

test('list: filter and sort capsules with removable active chips', () => {
  assert.match(cards, /className="collection-sort" role="group"/);
  assert.match(cards, /aria-pressed=\{sort===key\}/);
  assert.match(cards, /collection-chip/);
  assert.match(globals, /\.collection-sort button\.is-active\{background:var\(--ink\)/);
  assert.match(globals, /\.collection-filters select\.is-active\{background-color:var\(--ink\)/);
  assert.match(globals, /\.catalog-category-nav a\.is-active\{background:var\(--ink\)/);
  // 排序逻辑仍按真实价格，缺价沉底
  assert.match(cards, /sort==='low'\?x-y:y-x/);
});

test('compare: glass pill checkbox on image, floating dock with removable chips', () => {
  assert.match(cards, /compare-select__box/);
  assert.match(globals, /\.compare-select\{position:absolute;left:14px;top:14px/);
  assert.match(globals, /\.compare-select\.is-checked \.compare-select__box\{background:var\(--action\)/);
  assert.match(cards, /compare-dock__chip/);
  assert.match(cards, /onCompare\(p\.productId,false\)/);
  assert.match(globals, /\.compare-dock\{position:fixed;left:50%/);
  assert.match(globals, /\.compare-dock__cta\{[^}]*background:var\(--action\)/);
  // 对比上限逻辑不变
  assert.match(cards, /visibleCompareIds\.length>=comparisonLimit/);
});

test('compare tables: unified visual, dialog differences-only, missing stays —', () => {
  assert.match(cards, /compare-diff-toggle/);
  assert.match(cards, /diffSpecLabels/);
  assert.match(cards, /compare-head-card/);
  assert.match(comparison, /model-comparison__price/);
  assert.match(comparison, /compare-detail-link/);
  assert.match(globals, /\.model-comparison__wrap\{[^}]*border-radius:24px/);
  assert.match(globals, /\.compare-dialog\{[^}]*border-radius:28px/);
  // 不编造：缺失参数仍标 —
  assert.match(comparison, /value \? cleanSpecText\(value, locale\) : '—'/);
  assert.match(cards, /\|\|'—'/);
  // 模块编号保留
  assert.match(listing, /data-module-id="ALSVID-L02"/);
  assert.match(listing, /catalog-eyebrow/);
});

test('list retest fixes: compare dialog toggle not crushed, no table h-scroll', () => {
  // 旧 header button 40px 圆规则不得再压住胶囊开关
  assert.match(globals, /\.compare-dialog header \.compare-diff-toggle\{width:auto;height:auto;flex:none;white-space:nowrap/);
  assert.match(globals, /\.compare-dialog header\{flex-wrap:wrap\}/);
  assert.match(globals, /\.compare-dialog__tools\{flex:none;margin-left:auto\}/);
  // 窄屏表格定宽布局，不再 min-width 逼横向滚动
  assert.match(globals, /@media\(max-width:900px\)\{[^}]*\.compare-table-wrap\{overflow-x:hidden\}/);
  assert.match(globals, /\.compare-table-wrap table\{min-width:0;width:100%;table-layout:fixed\}/);
});

test('list retest fixes: drawer fits viewport, parallel load, skeleton', () => {
  assert.match(globals, /\.alsvid-cart-drawer\{width:min\(100%,max\(420px,33\.333vw\)\);max-width:100%\}/);
  assert.match(globals, /\.alsvid-cart-drawer-qty\{flex-wrap:wrap\}/);
  assert.match(globals, /\.alsvid-cart-drawer-lines\{overflow-x:hidden\}/);
  // 访客商品与 auth 并行；刷新保留旧行；首次加载骨架
  assert.match(drawer, /const guestProducts=Promise\.all/);
  assert.match(drawer, /if\(!keepRows\)setBusy\(true\);setError\(false\);/);
  assert.doesNotMatch(drawer, /setRows\(\[\]\)/);
  assert.match(drawer, /alsvid-cart-drawer-skeleton/);
  assert.match(globals, /\.alsvid-cart-drawer-skeleton span\{/);
});

test('list retest fixes: compact config chips reserve check space', () => {
  assert.match(globals, /\.purchase-controls--compact \.variant-option\{flex:1 1 132px;max-width:calc\(50% - 4px\)\}/);
  assert.match(globals, /\.purchase-controls--compact \.variant-option__label\{[^}]*padding:10px 36px 10px 12px\}/);
  assert.match(globals, /\.purchase-controls--compact \.variant-option__label strong\{[^}]*overflow-wrap:anywhere/);
  assert.match(globals, /\.purchase-controls--compact \.variant-option\.selected \.variant-option__label::after\{top:8px;right:8px/);
});

test('list retest fixes: category bar one row, dock bottom space', () => {
  assert.match(globals, /\.catalog-category-nav\{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding-block:8px\}/);
  assert.match(globals, /\.catalog-category-nav a\{flex:none;min-height:40px/);
  assert.match(globals, /body:has\(\.compare-dock\)\{padding-bottom:132px\}/);
  assert.match(globals, /@media\(max-width:720px\)\{body:has\(\.compare-dock\)\{padding-bottom:200px\}\}/);
});

test('list retest fixes: singular grammar and carousel previous', () => {
  assert.match(cards, /shown\.length===1\?'Produkt':'Produkte'/);
  assert.match(cards, /shown\.length===1\?'product':'products'/);
  assert.match(cms, /cat\.count===1\?'Produkt':'Produkte'/);
  assert.match(cards, /className="collection-prev" aria-label=\{t\.prev\}/);
  assert.match(cards, /prev:'Vorheriges Bild'/);
  assert.match(cards, /\(i-1\+product\.images\.length\)%product\.images\.length/);
  assert.match(globals, /\.collection-prev\{position:absolute;left:14px/);
});
