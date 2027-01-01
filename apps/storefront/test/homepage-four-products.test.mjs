import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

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
