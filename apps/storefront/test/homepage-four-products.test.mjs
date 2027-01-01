import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { prepareLayoutSnapshot, stripHomepageAccessorySection } from '../src/lib/layout-snapshot.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const snapshot = read('src/lib/layout-snapshot.ts');
const homeRoute = read('src/app/[locale]/page.tsx');
const legacyHome = read('src/website/_components/home/home-page.tsx');
const showcase = read('src/components/model-showcase.tsx');
const seo = read('src/lib/seo.ts');

test('homepage shows exactly the four models in the showcase', () => {
  const models = showcase.match(/\{ key: '(?:a1|l1|a1Ultra|l1Pro)'/g) || [];
  assert.equal(models.length, 4);
});

test('visitor snapshot strips the accessory product section, preview keeps it', () => {
  assert.match(snapshot, /export function stripHomepageAccessorySection/);
  assert.match(snapshot, /stripHomepageAccessorySection\(stripDuplicateModelSection\(sceneFixed\)\)/);
  assert.match(homeRoute, /hideDuplicateModelSection: !preview && !layoutReview/);
});

// 线上英语快照的真实形状：class 在 id 前、哈希类名、六张配件卡。
const accessorySection = (locale, cards) =>
  `<section class="dmqd4G_accessories dmqd4G_section" id="accessories"><h2>${locale}</h2>${cards.map((card) => `<article><h3>${card}</h3><a href="/${locale}/explore/cup-holder">Learn more</a></article>`).join('')}</section>`;

test('english visitor homepage strips the six accessory cards, preview keeps them', () => {
  const cards = ['Quick-release bottle holder', 'Front basket', 'Rear rack', 'Mudguards', 'Bike lights', 'Battery and upgrade parts'];
  const html = `<section id="tech">tech</section>${accessorySection('en', cards)}<section id="about">about</section>`;
  const visitor = prepareLayoutSnapshot(html, 'en', { hideDuplicateModelSection: true });
  for (const card of cards) assert.ok(!visitor.includes(card), card);
  assert.ok(!visitor.includes('id="accessories"'));
  assert.ok(visitor.includes('tech') && visitor.includes('about'));
  const preview = prepareLayoutSnapshot(html, 'en');
  for (const card of cards) assert.ok(preview.includes(card), card);
});

test('german and chinese accessory sections strip the same way', () => {
  for (const [locale, card] of [['de', 'Frontkorb'], ['zh', '前置车篮']]) {
    const html = `${accessorySection(locale, [card])}<section id="dealer">dealer</section>`;
    const visitor = prepareLayoutSnapshot(html, locale, { hideDuplicateModelSection: true });
    assert.ok(!visitor.includes(card), locale);
    assert.ok(visitor.includes('dealer'), locale);
  }
});

test('accessory strip also matches hashed class without id and removes every section', () => {
  const classOnly = '<section class="x9_accessories x9_section"><h3>Front basket</h3></section>';
  const html = `${classOnly}<p>keep</p>${accessorySection('en', ['Rear rack'])}`;
  const stripped = stripHomepageAccessorySection(html);
  assert.equal(stripped, '<p>keep</p>');
  // 类名只是包含 accessories 字样的普通区块不得误删。
  const hero = '<section class="accessories-hero">hero</section>';
  assert.equal(stripHomepageAccessorySection(hero), hero);
});

test('CMS homepage cannot stack product blocks on top of the four models', () => {
  assert.match(homeRoute, /homepageProductBlockKeys = new Set\(\['productGallery', 'productList', 'productCategory', 'accessories'\]\)/);
  assert.match(homeRoute, /cmsReview \? cmsHome\.blocks : cmsHome\.blocks\.filter/);
});

test('legacy fallback renders exactly four canonical vehicles and no accessories', () => {
  assert.match(legacyHome, /homeModelFallbacks\.map\(fallback =>/);
  assert.match(legacyHome, /item\.kind === 'vehicle' && item\.slug === fallback\.slug/);
  assert.doesNotMatch(legacyHome, /id="accessories"|accessory-grid|catalogAccessoriesUrl/);
  const slugs = legacyHome.match(/slug: "carbon-e-bike-klapprad-[^"]+"/g) || [];
  assert.equal(slugs.length, 4);
});

test('seo helpers referenced by the vehicle page exist', () => {
  for (const name of ['organizationStub', 'brandNode', 'buildFaqNode', 'specPropertyNodes']) {
    assert.match(seo, new RegExp(`export function ${name}\\(`), name);
  }
});
