import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const globals = read('src/app/globals.css');
const cards = read('src/components/collection-cards.tsx');
const comparison = read('src/components/model-comparison.tsx');
const listing = read('src/app/[locale]/e-bikes/page.tsx');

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
