'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assertLegacyHomepageWritable, HOME_PUBLICATION_LOCK } = require('../homepage-publication-source');
const { readApp } = require('./_layout');

function dbFor(pages) {
  return { async query(sql, [scope]) {
    assert.match(sql, /path='\/'/);
    assert.match(sql, /page_type IN \('home','custom'\)/);
    assert.match(sql, /status='active'/);
    assert.match(sql, /published IS NOT NULL/);
    assert.match(sql, /locale=\$1 OR locale='\*'/);
    return { rows: pages.filter(p => p.path === '/' && ['home','custom'].includes(p.type) && p.status === 'active' && p.published != null && (scope === 'all' || p.locale === scope || p.locale === '*')).map(p => ({ locale: p.locale })) };
  }};
}
const page = (locale, extra = {}) => ({ locale, type: 'home', path: '/', status: 'active', published: { blocks: [] }, ...extra });
const conflict = e => e.statusCode === 409 && /CMS/.test(e.message);

test('legacy release remains available before CMS migration, including drafts and disabled pages', async () => {
  await assertLegacyHomepageWritable(dbFor([page('de', {published: null}), page('en', {status:'disabled'}), page('zh', {path:'/brand',type:'custom'})]));
});
test('CMS takes ownership per locale and blocks an overlapping full release', async () => {
  const db = dbFor([page('de')]);
  await assert.rejects(assertLegacyHomepageWritable(db, 'de'), conflict);
  await assert.rejects(assertLegacyHomepageWritable(db, 'all'), conflict);
  await assertLegacyHomepageWritable(db, 'zh');
  await assertLegacyHomepageWritable(db, 'en');
});
test('wildcard and legacy custom root CMS publications also own the homepage', async () => {
  for (const scope of ['zh','en','de','all']) {
    await assert.rejects(assertLegacyHomepageWritable(dbFor([page('*', {type:'custom'})]), scope), conflict);
  }
});
test('invalid scope and unavailable database cannot silently authorize legacy release', async () => {
  await assert.rejects(assertLegacyHomepageWritable(dbFor([]), 'fr'), e => e.statusCode === 400);
  await assert.rejects(assertLegacyHomepageWritable({query: async () => {throw new Error('DB unavailable')}}), /DB unavailable/);
});
test('CMS and legacy release writes serialize on the same home lock and recheck ownership', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const catalog = fs.readFileSync(path.join(__dirname, '..', 'catalog.js'), 'utf8');
  const cms = fs.readFileSync(path.join(__dirname, '..', 'cms.js'), 'utf8');
  assert.match(HOME_PUBLICATION_LOCK, /alsvid_v2:storefront:layout-home/);
  for (const [start, scope] of [['async function publishStorefrontLayoutDraft','all'], ['async function publishStorefrontLocale','locale'], ['async function rollbackStorefrontLayout','all']]) {
    const block = catalog.slice(catalog.indexOf(start));
    const lock = block.indexOf('await c.query(HOME_PUBLICATION_LOCK)');
    const check = block.indexOf(scope === 'all' ? "await assertLegacyHomepageWritable(c, 'all')" : 'await assertLegacyHomepageWritable(c, locale)');
    assert.ok(lock >= 0 && check > lock && check < block.indexOf('FOR UPDATE'), start);
  }
  assert.ok(cms.includes("if (old.path === '/' && ['home', 'custom'].includes(old.pageType)) await c.query(HOME_PUBLICATION_LOCK)"));
  assert.ok(catalog.includes('await assertLegacyHomepageWritable(pool, scope)'));
});

test('legacy editor exposes CMS ownership and disables conflicting controls', () => {
  const editor = readApp('client', 'src', 'pages', 'StorefrontBuilderAdmin.jsx');
  const history = readApp('client', 'src', 'pages', 'StorefrontLayoutVersions.jsx');
  assert.ok(editor.includes('localeStatus?.cmsOwners || []'));
  assert.ok(editor.includes('cmsOwned={cmsOwners.length > 0}'));
  assert.ok(editor.includes("cmsOwned || (code !== 'zh' && cov === 0)"));
  assert.ok(history.includes('if (busy || cmsOwned) return;'));
  assert.ok(history.includes('disabled={Boolean(busy) || isCurrent || cmsOwned}'));
});
