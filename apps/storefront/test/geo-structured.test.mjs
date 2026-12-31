import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildFaqNode, buildOrganizationGraph, buildWebPageGraph, homeSearchMetadata, specPropertyNodes } from '../src/lib/seo.ts';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const origin = 'https://www.alsvidbike.com';

test('geo: FAQPage node mirrors visible Q&A and drops empty entries', () => {
  const node = buildFaqNode([
    { question: 'Q1', answer: 'A1' },
    { question: '', answer: 'orphan' },
    { question: 'Q2', answer: '  ' },
  ]);
  assert.equal(node['@type'], 'FAQPage');
  assert.deepEqual(node.mainEntity, [{
    '@type': 'Question',
    name: 'Q1',
    acceptedAnswer: { '@type': 'Answer', text: 'A1' },
  }]);
  assert.equal(buildFaqNode([]), null);
});

test('geo: brand entity ids are consistent across graphs', () => {
  const org = buildOrganizationGraph(origin, 'de', 'desc');
  const types = org['@graph'].map((node) => node['@type']);
  assert.deepEqual(types, ['Organization', 'Brand', 'WebSite']);
  assert.equal(org['@graph'][0].brand['@id'], `${origin}/#brand`);
  assert.deepEqual(org['@graph'][2].inLanguage, ['de', 'en', 'zh']);
  assert.match(org['@graph'][2].potentialAction.target.urlTemplate, /\/de\/search\?q=\{search_term_string\}$/);
  // 未核实的 sameAs/contactPoint 不得编造
  assert.equal('sameAs' in org['@graph'][0], false);
  assert.equal('contactPoint' in org['@graph'][0], false);

  const page = buildWebPageGraph({
    siteUrl: origin, locale: 'en', path: '/services', name: 'Service', description: 'd',
    homeLabel: 'Home', pageLabel: 'Service', faqItems: [{ question: 'Q', answer: 'A' }],
  });
  const faq = page['@graph'].find((node) => node['@type'] === 'FAQPage');
  assert.equal(faq['@id'], `${origin}/en/services#faq`);
  assert.equal(page['@graph'][0]['@id'], `${origin}/#organization`);
});

test('geo: specs enter additionalProperty verbatim, empties dropped', () => {
  assert.deepEqual(specPropertyNodes([
    { label: 'Weight', value: '14.5 kg' },
    { label: '', value: 'x' },
    { label: 'Motor', value: '' },
  ]), [{ '@type': 'PropertyValue', name: 'Weight', value: '14.5 kg' }]);
});

test('geo: home fallback titles carry category words in all three languages', () => {
  assert.equal(homeSearchMetadata('de', '', '', 'Für Freiheit entwickelt', 'x').title, 'Carbon-E-Falträder');
  assert.equal(homeSearchMetadata('en', '', '', 'Engineered for freedom', 'x').title, 'Carbon Folding E-Bikes');
  assert.equal(homeSearchMetadata('zh', '', '', '为自由而生', 'x').title, '碳纤维折叠电动自行车');
  // CMS 明确标题优先
  assert.equal(homeSearchMetadata('en', 'Custom Title', '', 'Engineered for freedom', 'x').title, 'Custom Title');
});

test('geo: llms.txt route and explicit AI crawler policy exist', () => {
  const llms = read('src/app/llms.txt/route.ts');
  assert.match(llms, /non-binding order requests/);
  assert.match(llms, /no publicly searchable dealer or service locations/);
  assert.match(llms, /getProducts\('de'\)/);
  const robots = read('src/app/robots.ts');
  for (const bot of ['OAI-SearchBot', 'PerplexityBot', 'Claude-SearchBot', 'GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot']) {
    assert.match(robots, new RegExp(bot), bot);
  }
  assert.match(robots, /'\/\*\/account'/);
});

test('geo: services FAQ single source for visible copy and JSON-LD, all answers in SSR', () => {
  assert.match(read('src/app/[locale]/services/page.tsx'), /faqItems: SERVICE_FAQS\[currentLocale\]/);
  const view = read('src/app/[locale]/services/services-view.tsx');
  assert.match(view, /faqs: SERVICE_FAQS\.de/);
  assert.match(view, /hidden=\{!isOpen\}/);
  assert.doesNotMatch(view, /\{isOpen && \(/);
});

test('geo: product pages publish FAQ/specs/seller and suppress draft JSON-LD', () => {
  const vehicle = read('src/app/[locale]/e-bikes/[slug]/page.tsx');
  assert.match(vehicle, /buildFaqNode\(design\.faq\)/);
  assert.match(vehicle, /additionalProperty: specNodes/);
  assert.match(vehicle, /seller: \{ '@id': `\$\{siteUrl\}\/#organization` \}/);
  assert.match(vehicle, /!previewField && !query\?\.reviewToken && !listingReview/);
  const part = read('src/app/[locale]/products/[slug]/page.tsx');
  assert.match(part, /specPropertyNodes\(product\.specifications\)/);
  assert.match(part, /\{!listingReview && <script type="application\/ld\+json"/);
});

test('geo: CMS/legal/explore pages carry WebPage graph, explore titles are trilingual', () => {
  assert.match(read('src/app/[locale]/[...slug]/page.tsx'), /buildWebPageGraph/);
  assert.match(read('src/app/[locale]/legal/[slug]/page.tsx'), /buildWebPageGraph/);
  const explore = read('src/app/[locale]/explore/[model]/page.tsx');
  assert.match(explore, /FC1 Faltrad im Detail/);
  assert.match(explore, /FC1 折叠车详解/);
  assert.match(explore, /jsonLdScript/);
  // A1 Ultra 静态 FAQ 不再宣称已认证，与 fc1 口径一致
  const a1 = read('src/lib/a1-ultra-product-data.ts');
  assert.doesNotMatch(a1, /完全合规|Fully compliant|entspricht voll/);
  assert.match(a1, /仍在核对中/);
  // 根描述三语
  assert.match(read('src/components/root-html.tsx'), /ROOT_DESCRIPTIONS/);
  assert.match(read('src/app/[locale]/layout.tsx'), /rootMetadata\(locale\)/);
});

test('geo: home ItemList and listing CMS FAQ are structured, review state suppressed', () => {
  const org = buildOrganizationGraph(origin, 'de', 'd', [{ name: 'A1', url: `${origin}/de/e-bikes/a1` }]);
  const list = org['@graph'].find((node) => node['@type'] === 'ItemList');
  assert.equal(list.numberOfItems, 1);
  assert.equal(list.itemListElement[0].url, `${origin}/de/e-bikes/a1`);
  const listing = read('src/app/[locale]/e-bikes/page.tsx');
  assert.match(listing, /buildFaqNode\(faqItems\)/);
  assert.match(listing, /\{!reviewPreview && <script type="application\/ld\+json"/);
  assert.match(read('src/app/[locale]/page.tsx'), /getProducts\(locale, undefined, 'vehicle'\)/);
});

test('seo: internal links normalized, h1 unique, legal links only when published', () => {
  const cms = read('src/components/cms-blocks.tsx');
  assert.match(cms, /export function siteHref\(href: string, locale: Locale\)/);
  assert.match(cms, /primaryHeadingUsed/);
  assert.match(read('src/app/[locale]/page.tsx'), /allowPrimaryHeading=\{false\}/);
  assert.match(read('src/app/[locale]/dealers/dealers-view.tsx'), /privacyPublished \? \(/);
  assert.match(read('src/components/test-ride-booking.tsx'), /privacyPublished \? <Link/);
  assert.match(read('src/components/collection-cards.tsx'), /priority=\{index<2\}/);
  assert.match(read('src/app/[locale]/e-bikes/[slug]/page.tsx'), /aria-label="breadcrumb"/);
});
