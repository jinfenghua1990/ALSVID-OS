'use strict';
// 一人公司放宽：管理员直接发布免预览回执；无管理员身份仍拒绝；预览路径仍严格。
const test = require('node:test');
const assert = require('node:assert/strict');
const home = require('../cms-home-review');
const template = require('../product-template-review');
const shell = require('../shell-release-review');
const layout = require('../storefront-layout-review');
const listing = require('../storefront-listing-review');

test('admin direct publish skips preview receipts across all release gates', () => {
  const homePage = { id: 'h1', pageType: 'home', path: '/', locale: 'de', revision: 3, draft: { blocks: [] } };
  assert.deepEqual(home.requireReviewedRelease(homePage, 'admin-1', { directPublish: true }), { direct: true, slots: [] });
  assert.throws(() => home.requireReviewedRelease(homePage, null, { directPublish: true }), /须由管理员发布/);
  assert.throws(() => home.requireReviewedRelease(homePage, 'admin-1', {}), /必须确认全部六项预览/);

  const tpl = { id: 't1', pageType: 'product_template', path: '/products', locale: 'de', revision: 2, draft: { blocks: [] } };
  assert.deepEqual(template.requireReviewedRelease(tpl, 'admin-1', { directPublish: true }), { direct: true, slots: [] });
  assert.throws(() => template.requireReviewedRelease(tpl, null, { directPublish: true }), /须由管理员发布/);

  const shellPage = { id: 's1', pageType: 'shared_module', path: '/site-shell/header', status: 'active', locale: 'de', revision: 5, draft: { siteShell: { kind: 'header' } } };
  assert.deepEqual(shell.requireReviewedRelease(shellPage, 'admin-1', { directPublish: true }), { direct: true, slots: [] });
  assert.throws(() => shell.requireReviewedRelease(shellPage, null, { directPublish: true }), /须由管理员发布/);
  assert.throws(() => shell.requireReviewedRelease(shellPage, 'admin-1', {}), /十八项预览/);

  assert.deepEqual(layout.approve({ revision: 9, actor: 'admin-1', scope: 'de', directPublish: true }), { direct: true, slots: [] });
  assert.throws(() => layout.approve({ revision: 9, actor: null, scope: 'de', directPublish: true }), /无效/);

  const item = { id: 'l1', slug: 'a1', channel: 'website', revision: 4, draft: { languages: {} } };
  assert.deepEqual(listing.approve(item, 'admin-1', null, null, null, true), { direct: true, slots: [] });
  assert.throws(() => listing.approve(item, 'admin-1', null, null), /必须确认全部六项预览/);
});
