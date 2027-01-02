import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyticsConfigFromEnv,
  buildCollectionPageGraph,
  buildOrganizationGraph,
  buildSocialMetadata,
  buildWebPageGraph,
  homeSearchMetadata,
  humanizeColorCode,
  localeAlternates,
  localeSearchLanguages,
  pageTitle,
  serializeJsonLd,
  vehicleSearchLanguages,
  vehicleSearchTitle,
} from '../src/lib/seo.ts';

const readSrc = (rel) => fs.readFileSync(path.join(process.cwd(), 'src', rel), 'utf8');

test('German homepage replaces the old slogan title without overriding custom CMS copy', () => {
  const tagline = 'Für Freiheit entwickelt';
  const metadata = (title, description) => homeSearchMetadata('de', title, description, tagline, '');
  assert.equal(metadata('ALSVID — Für Freiheit entwickelt').title, 'Carbon-E-Falträder');
  assert.equal(metadata(undefined).title, 'Carbon-E-Falträder');
  assert.match(metadata(undefined, ' ').description, /Carbon-E-Bikes von ALSVID/);
  assert.deepEqual(metadata('Pendler-E-Bikes | ALSVID', 'Individueller Text'), {
    title: 'Pendler-E-Bikes', description: 'Individueller Text',
  });
  assert.equal(homeSearchMetadata('en', undefined, undefined, 'Engineered for freedom', '').title, 'Carbon Folding E-Bikes');
  assert.equal(homeSearchMetadata('zh', undefined, undefined, '为自由而生', '').title, '碳纤维折叠电动自行车');
});

test('vehicle hreflang excludes unavailable languages and only defaults to German when available', () => {
  const origin = 'https://www.alsvidbike.com';
  assert.deepEqual(vehicleSearchLanguages(origin, 'a1 ultra', ['en', 'fr']), {
    en: origin + '/en/e-bikes/a1%20ultra',
  });
  assert.deepEqual(vehicleSearchLanguages(origin, 'a1', new Set(['zh','de'])), {
    de: origin + '/de/e-bikes/a1',
    zh: origin + '/zh/e-bikes/a1',
    'x-default': origin + '/de/e-bikes/a1',
  });
});

test('vehicle titles use the brand once', () => {
  assert.deepEqual(vehicleSearchTitle('ALSVID A1 Ultra · ALSVID'), { absolute: 'ALSVID A1 Ultra' });
  assert.equal(vehicleSearchTitle('A1 Ultra | ALSVID'), 'A1 Ultra');
  assert.equal(pageTitle('Service & Support · ALSVID'), 'Service & Support');
});

test('localeAlternates builds canonical, tri-lingual hreflang and x-default consistently', () => {
  const origin = 'https://www.alsvidbike.com';
  assert.deepEqual(localeAlternates(origin, 'en', '/accessories'), {
    canonical: `${origin}/en/accessories`,
    languages: {
      de: `${origin}/de/accessories`,
      en: `${origin}/en/accessories`,
      zh: `${origin}/zh/accessories`,
      'x-default': `${origin}/de/accessories`,
    },
  });
  assert.deepEqual(localeSearchLanguages(origin, '/', ['en', 'zh']), {
    en: `${origin}/en`,
    zh: `${origin}/zh`,
  });
});

test('social metadata, color humanization, JSON-LD builders and analytics env validation work cleanly', () => {
  const origin = 'https://www.alsvidbike.com';
  const social = buildSocialMetadata({
    siteUrl: origin,
    locale: 'de',
    path: '/e-bikes',
    title: 'Carbon E-Bike Falträder',
    description: 'Modelle vergleichen',
    imageUrl: '/api/public/cms-media/123',
  });
  assert.equal(social.openGraph.siteName, 'ALSVID');
  assert.equal(social.openGraph.url, `${origin}/de/e-bikes`);
  assert.deepEqual(social.openGraph.images, [{ url: `${origin}/api/public/cms-media/123`, alt: 'Carbon E-Bike Falträder · ALSVID' }]);
  assert.equal(social.twitter.card, 'summary_large_image');

  assert.equal(humanizeColorCode('GRY', 'de'), 'Grau');
  assert.equal(humanizeColorCode('PUR', 'zh'), '紫色');
  assert.equal(humanizeColorCode('CUSTOM', 'en'), 'CUSTOM');

  const org = buildOrganizationGraph(origin, 'de', 'Desc');
  assert.equal(org['@graph'][0]['@type'], 'Organization');
  assert.equal(org['@graph'].find((node) => node['@type'] === 'Brand')['@id'], `${origin}/#brand`);
  assert.equal(org['@graph'].find((node) => node['@type'] === 'WebSite')['@id'], `${origin}/#website`);
  const col = buildCollectionPageGraph({
    siteUrl: origin,
    locale: 'de',
    path: '/e-bikes',
    name: 'E-Bikes',
    description: 'Desc',
    homeLabel: 'Startseite',
    items: [{ name: 'A1', url: `${origin}/de/e-bikes/a1` }],
  });
  assert.equal(col['@graph'].some(node => node['@type'] === 'ItemList'), true);
  assert.equal(buildWebPageGraph({ siteUrl: origin, locale: 'de', path: '/brand', name: 'Brand', description: 'D', homeLabel: 'Home', pageLabel: 'Brand', type: 'AboutPage' })['@graph'].some(node => node['@type'] === 'AboutPage'), true);
  assert.equal(serializeJsonLd({ html: '</script>' }).includes('</script>'), false);

  assert.deepEqual(analyticsConfigFromEnv({
    PLAUSIBLE_DOMAIN: 'www.alsvidbike.com',
    PLAUSIBLE_SCRIPT_URL: 'https://plausible.alsvidbike.com/js/script.js',
    GOOGLE_SITE_VERIFICATION: 'abc123',
  }), {
    plausibleDomain: 'www.alsvidbike.com',
    plausibleScriptUrl: 'https://plausible.alsvidbike.com/js/script.js',
    googleVerification: 'abc123',
  });
  assert.equal(analyticsConfigFromEnv({
    PLAUSIBLE_DOMAIN: 'bad domain!',
    PLAUSIBLE_SCRIPT_URL: 'http://insecure.test/script.js',
  }).plausibleScriptUrl, '');
});

test('critical technical SEO fixes remain wired across storefront routes', () => {
  const robots = readSrc('app/robots.ts');
  assert.match(robots, /\/api\/catalog\/products\/\*\/images\//);
  assert.match(robots, /\/api\/public\/cms-media\//);
  // 车型图 model-media 须与 home/sku/cms 同口径放行，否则 Google 抓不到三图
  assert.match(robots, /\/api\/public\/model-media\//);
  assert.match(robots, /\/\*\/cart/);

  // 同源代理白名单必须放行 model-media：后台路由已存在但代理未放行时
  // /api/public/model-media/* 在 8091 直接 404，三图全破（2027-01-02 实测根因）
  const proxy = readSrc('app/api/[...path]/route.ts');
  assert.match(proxy, /\/api\\\/public\\\/model-media\\\//);

  const cart = readSrc('app/[locale]/cart/page.tsx');
  assert.match(cart, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false/);

  const services = readSrc('app/[locale]/services/page.tsx');
  const serviceTitles = services.match(/const TITLES[\s\S]*?\};/)?.[0] || '';
  assert.ok(serviceTitles.length > 0);
  assert.doesNotMatch(serviceTitles, /ALSVID/);

  const footer = readSrc('components/site-shell-frame.tsx');
  assert.doesNotMatch(footer, /accessories\/front-basket|accessories\/rear-rack|accessories\/lighting/);

  const newsletter = readSrc('app/[locale]/newsletter/page.tsx');
  assert.doesNotMatch(newsletter, /method="get"|<form\b|query\.email/);

  const ebikeDetail = readSrc('app/[locale]/e-bikes/[slug]/page.tsx');
  assert.doesNotMatch(ebikeDetail, /slug\.includes\(['"]a1-ultra['"]\)/);

  const localeLayout = readSrc('app/[locale]/layout.tsx');
  assert.doesNotMatch(localeLayout, /robots\s*:\s*\{\s*index\s*:\s*true/);

  assert.equal(fs.existsSync(path.join(process.cwd(), 'src/app/favicon.ico')), true);
  assert.equal(fs.existsSync(path.join(process.cwd(), 'src/app/global-not-found.tsx')), true);
  assert.equal(fs.existsSync(path.join(process.cwd(), 'public/a1-ultra-preview.html')), false);
  assert.equal(fs.existsSync(path.join(process.cwd(), 'public/l1-pro-preview.html')), false);
  assert.equal(fs.existsSync(path.join(process.cwd(), 'public/admin-rounding.css')), false);

  const apiClient = readSrc('lib/alsvid-api.ts');
  const getProductsFn = apiClient.match(/export async function getProducts[\s\S]*?\n\}/)?.[0] || '';
  assert.ok(getProductsFn.includes('getJson<'));
  assert.doesNotMatch(getProductsFn, /getJsonLive/);
});

test('product social metadata avoids Next-invalid openGraph type product', () => {
  // Next 16 渲染 openGraph.type:'product' 直接抛 Invalid OpenGraph type，
  // 四款详情页 title/description/OG 全丢；og:type 改走 other 输出。
  const social = buildSocialMetadata({
    siteUrl: 'https://www.alsvidbike.com',
    locale: 'de',
    path: '/e-bikes/carbon-e-bike-klapprad-a1',
    title: 'ALSVID A1 E-Bike Faltrad',
    description: 'Carbon-Faltrad',
    type: 'product',
  });
  assert.equal(social.openGraph.type, undefined);
  assert.deepEqual(social.other, { 'og:type': 'product' });
  const website = buildSocialMetadata({
    siteUrl: 'https://www.alsvidbike.com', locale: 'de', path: '/e-bikes', title: 'Modelle',
  });
  assert.equal(website.openGraph.type, 'website');
  assert.equal(website.other, undefined);
});
