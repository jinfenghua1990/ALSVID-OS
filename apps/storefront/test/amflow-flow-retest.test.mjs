import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isValidEmail, quantityErrorKind } from '../src/lib/form-validation.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const globals = read('src/app/globals.css');
const cart = read('src/components/cart-actions.tsx');
const shell = read('src/components/account/account-shell.tsx');
const registration = read('src/components/account/registration-form.tsx');
const searchPage = read('src/app/[locale]/search/page.tsx');
const searchForm = read('src/components/search-form.tsx');

test('validation lib: email + quantity cause kinds', () => {
  assert.equal(isValidEmail('a@b.de'), true);
  assert.equal(isValidEmail(' a@b.co '), true);
  assert.equal(isValidEmail('a@b'), false);
  assert.equal(isValidEmail('a b@c.de'), false);
  assert.equal(isValidEmail(''), false);
  assert.equal(quantityErrorKind(''), 'empty');
  assert.equal(quantityErrorKind('  '), 'empty');
  assert.equal(quantityErrorKind(NaN), 'empty');
  assert.equal(quantityErrorKind('1.5'), 'integer');
  assert.equal(quantityErrorKind('abc'), 'integer');
  assert.equal(quantityErrorKind('0'), 'min');
  assert.equal(quantityErrorKind('-3'), 'min');
  assert.equal(quantityErrorKind('101'), 'max');
  assert.equal(quantityErrorKind('1'), null);
  assert.equal(quantityErrorKind(100), null);
});

test('cart steps: pushState history, popstate restore, draft survives back/reload', () => {
  assert.match(cart, /window\.history\.pushState\(\{alsvidCartStep:next\}/);
  assert.doesNotMatch(cart, /history\.replaceState\(null,'','\/'\+locale\+'\/cart'\+/);
  assert.match(cart, /addEventListener\('popstate', onPopState\)/);
  assert.match(cart, /stateStep===2\|\|params\.get\('step'\)==='checkout'\?2:1/);
  // 表单草稿 sessionStorage 恢复/保存/成功清除，默认地址不覆盖草稿
  assert.match(cart, /alsvid-cart-checkout-draft-v1/);
  assert.match(cart, /sessionStorage\.setItem\(checkoutDraftKey, JSON\.stringify\(\{ delivery, guestEmail, quantities \}\)\)/);
  assert.match(cart, /defaultAddress && !hasDraftRef\.current/);
  assert.ok((cart.match(/clearCheckoutDraft\(\)/g) || []).length >= 3);
  // 成功后后退不被 initialStep 同步打回结算步
  assert.match(cart, /if \(!success\) setStep\(initialOrderId\?3:initialStep\)/);
});

test('checkout form: custom trilingual validation, summary + near field errors, no native bubbles', () => {
  assert.match(cart, /<form className="cart-checkout" noValidate onSubmit=\{submit\}>/);
  assert.match(cart, /cart-form-summary/);
  assert.match(cart, /checkOrder\.find\(field => errors\[field\]\)/);
  assert.match(cart, /document\.getElementById\('cart-field-'\+first\)\?\.focus\(\)/);
  for (const text of ['Bitte prüfen Sie die markierten Felder.', 'Please check the highlighted fields.', '请检查标红的字段。',
    'Bitte eine gültige E-Mail-Adresse eingeben.', 'Please enter a valid email address.', '请输入有效的电子邮箱。',
    'Bitte ausfüllen.', 'This field is required.', '此项必填。']) assert.ok(cart.includes(text), text);
  // 结算/找回表单不再靠 required/pattern 原生气泡
  const checkoutForm = cart.slice(cart.indexOf('className="cart-checkout" noValidate'));
  assert.doesNotMatch(checkoutForm, /<input required/);
  assert.doesNotMatch(checkoutForm, /pattern=/);
  assert.match(cart, /<form noValidate onSubmit=\{recoverGuestOrder\}>/);
  assert.match(cart, /recoveryTokenInvalid/);
  assert.match(globals, /\.cart-checkout input\[aria-invalid="true"\][^{]*\{outline:2px solid #b3261e/);
});

test('quantity: near red box and cause-specific wording (cart line + detail)', () => {
  assert.match(cart, /lineErrors\[key\]/);
  assert.match(cart, /id=\{'cart-qty-error-'\+index\}/);
  assert.match(cart, /qtyMessage\(raw\)/);
  for (const text of ['Die Menge muss mindestens 1 sein', 'Quantity must be at least 1', '数量至少为 1',
    'Höchstens 100 Stück', 'At most 100 units', '最多 100 件',
    'ganze Zahl', 'whole number', '须为整数']) assert.ok(cart.includes(text), text);
  assert.match(globals, /\.cart-qty input\[aria-invalid="true"\]\{outline:2px solid #b3261e!important/);
  assert.match(cart, /purchase-qty-error/);
  assert.match(globals, /\.purchase-controls \.purchase-qty>div:has\(input\[aria-invalid="true"\]\)\{outline:2px solid #b3261e/);
});

test('email code: invalid email disables send, custom near errors (login + registration)', () => {
  assert.match(shell, /<form className="account-form" noValidate onSubmit=\{submit\}>/);
  assert.match(shell, /challenge \? code\.length!==6 : !isValidEmail\(form\.username\)/);
  assert.match(shell, /account-field-error/);
  assert.doesNotMatch(shell, /<input required/);
  assert.match(registration, /noValidate onSubmit=\{submit\}/);
  assert.match(registration, /challenge \? code\.length !== 6 \|\| !passwordValid\(password\) : !isValidEmail\(email\)/);
  assert.match(registration, /email: trimmedEmail/);
  assert.doesNotMatch(registration, /<input[^>]*\srequired|pattern=/);
  for (const text of ['请输入有效的电子邮箱。', '请输入 6 位验证码。']) {
    assert.ok(registration.includes(text), text);
  }
  assert.match(globals, /\.account-form input\[aria-invalid="true"\]/);
});

test('search: empty query prompt near bar, in-box clear ×', () => {
  assert.match(searchPage, /<SearchForm key=\{query\} locale=\{locale\} initialQuery=\{query\}\/>/);
  assert.match(searchForm, /className="collection-filters search-bar" role="search" noValidate onSubmit=\{submit\}/);
  for (const text of ['Bitte geben Sie ein Suchwort ein.', 'Please enter a search term.', '请输入搜索关键词。']) {
    assert.ok(searchForm.includes(text), text);
  }
  assert.match(searchForm, /className="search-empty-error" role="alert"/);
  assert.match(searchForm, /className="search-bar__clear" aria-label=\{t\.clear\}/);
  assert.match(searchForm, /wasActiveQuery/);
  assert.match(globals, /\.search-bar \.search-bar__clear\{position:absolute/);
  assert.match(globals, /::-webkit-search-cancel-button\{-webkit-appearance:none/);
  // 无结果/不可用反馈保留
  assert.match(searchPage, /t\.emptyHint/);
  assert.match(searchPage, /t\.unavailable/);
});
