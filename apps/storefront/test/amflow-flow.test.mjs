import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const globals = read('src/app/globals.css').replaceAll('\r\n', '\n');
const cart = read('src/components/cart-actions.tsx');
const shell = read('src/components/account/account-shell.tsx');
const search = read('src/app/[locale]/search/page.tsx');
const searchForm = read('src/components/search-form.tsx');

test('cart: step indicator, tile lines, capsule CTA, honest empty state', () => {
  assert.match(cart, /<ol className="transaction-steps"/);
  assert.match(cart, /step===i\+1\?'is-current':step>i\+1\?'is-done'/);
  assert.match(cart, /aria-current=\{step===i\+1\?'step':undefined\}/);
  assert.match(globals, /\.transaction-steps li\.is-current \.transaction-step__num\{background:var\(--ink\)/);
  assert.match(globals, /\.transaction-steps li\.is-done \.transaction-step__num\{background:var\(--action\)/);
  assert.match(globals, /\.cart-line\{background:var\(--tile\);border:0;border-radius:24px/);
  assert.match(globals, /\.flow-cta\{background:var\(--action\)!important/);
  assert.match(cart, /className="cart-notice cart-empty"/);
  assert.match(cart, /className="flow-skeleton" role="status"/);
  // 询价逻辑不变：访客提交/找回/认领端点与非约束性文案保留，不编造支付
  assert.match(cart, /\/api\/guest\/storefront\/orders\/submit/);
  assert.match(cart, /\/api\/guest\/storefront\/orders\/lookup/);
  assert.match(cart, /\/claim`/);
  assert.match(cart, /keine Online-Zahlung/);
  assert.doesNotMatch(cart, /stripe|paypal|checkout\.sessions/i);
});

test('checkout: review tile, form panel, field validation kept', () => {
  assert.match(cart, /className="cart-review"/);
  assert.match(cart, /className="cart-review__row"/);
  assert.match(globals, /\.cart-checkout\{[^}]*border-radius:24px;background:var\(--tile\)/);
  assert.match(globals, /\.cart-checkout input,\.cart-checkout select,\.cart-checkout textarea\{border:0!important;border-radius:16px!important/);
  assert.match(globals, /\.cart-success\{border:0;border-radius:24px;background:#0d0f0c/);
  // 失焦校验与保存数量前置逻辑不变
  assert.match(cart, /validateField\(field,value\)/);
  assert.match(cart, /disabled=\{busy\|\|Object\.keys\(quantities\)\.length>0\}/);
  assert.match(cart, /flow\.shipping/);
});

test('account: capsule nav, tile stats/links, login form panel, logic kept', () => {
  assert.match(shell, /account-page account-login/);
  assert.match(globals, /\.account-nav\{flex-wrap:nowrap;overflow-x:auto/);
  assert.match(globals, /\.account-nav a\.is-active\{background:var\(--ink\);color:#fff\}/);
  assert.match(globals, /\.account-stat\{border:0;border-radius:24px;background:var\(--tile\)/);
  assert.match(globals, /\.account-form\{[^}]*border-radius:24px;background:var\(--tile\)/);
  assert.match(globals, /\.account-form \.button\{background:var\(--action\)/);
  // 登录/邮箱码/回跳安全逻辑不变
  assert.match(shell, /\/api\/auth\/login/);
  assert.match(shell, /\/api\/auth\/email-login\/verify/);
  assert.match(shell, /safeReturnTo/);
  assert.match(shell, /aria-pressed=\{mode==='password'\}/);
});

test('search: capsule search bar, tile results, honest empty states', () => {
  assert.match(searchForm, /className="collection-filters search-bar" role="search"/);
  assert.match(search, /<SearchForm key=\{query\}/);
  assert.match(globals, /\.search-bar input\[type="search"\]\{min-height:56px;border:0!important;border-radius:999px!important/);
  assert.match(globals, /\.search-bar button\{[^}]*background:var\(--action\)/);
  assert.match(search, /className="collection-card search-card"/);
  assert.match(search, /className="search-card__cta"/);
  assert.match(search, /className="cart-notice search-empty"/);
  // 搜索逻辑与无结果/不可用反馈不变
  assert.match(search, /searchProducts\(locale, query\)/);
  assert.match(search, /t\.emptyHint/);
  assert.match(search, /t\.unavailable/);
});

test('flow pages: drawer CTA green, mobile + reduced motion', () => {
  assert.match(globals, /\.alsvid-cart-drawer-bottom \.button:not\(\.button--secondary\)\{background:var\(--action\)/);
  assert.match(globals, /@media\(max-width:720px\)\{\n  \.transaction-step__label\{display:none\}/);
  assert.match(globals, /prefers-reduced-motion:reduce\)\{\n  \.flow-cta/);
});
