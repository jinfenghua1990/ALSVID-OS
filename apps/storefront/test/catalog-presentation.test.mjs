import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildComparisonRows } from '../src/lib/product-comparison.ts';
import { catalogPrice } from '../src/lib/format.ts';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('comparison rows union public specs in first-seen order, missing stays empty', () => {
  const rows = buildComparisonRows([
    { specifications: [{ label: 'Gewicht', value: '14 kg' }, { label: 'Motor', value: '250 W' }] },
    { specifications: [{ label: ' motor ', value: '250 W Mittelmotor' }, { label: 'Akku', value: '378 Wh' }] },
    { specifications: [] },
  ]);
  assert.deepEqual(rows.map(r => r.label), ['Gewicht', 'Motor', 'Akku']);
  assert.deepEqual(rows[0].values, ['14 kg', '', '']);
  assert.deepEqual(rows[1].values, ['250 W', '250 W Mittelmotor', '']);
  assert.deepEqual(rows[2].values, ['', '378 Wh', '']);
});

test('comparison rows ignore blank labels and missing specification lists', () => {
  assert.deepEqual(buildComparisonRows([{ specifications: [{ label: ' ', value: 'x' }] }, {}]), []);
});

test('catalog price formats major units per locale and rejects invalid values', () => {
  assert.equal(catalogPrice('1999.00', 'EUR', 'de'), '1.999,00 €');
  assert.equal(catalogPrice('1999', 'EUR', 'en'), '€1,999.00');
  assert.equal(catalogPrice('', 'EUR', 'de'), '—');
  assert.equal(catalogPrice('abc', 'EUR', 'de'), '—');
  assert.equal(catalogPrice('-5', 'EUR', 'de'), '—');
});

test('model comparison table is wired on list and detail with missing marked —', () => {
  const component = read('../src/components/model-comparison.tsx');
  assert.match(component, /id="model-comparison"/);
  assert.match(component, /value \? cleanSpecText\(value, locale\) : '—'/);
  assert.match(read('../src/app/[locale]/e-bikes/page.tsx'), /<ModelComparison products=\{products\}/);
  assert.match(read('../src/app/[locale]/e-bikes/[slug]/page.tsx'), /<ModelComparison products=\{comparisonVehicles\} locale=\{locale\} currentSlug=\{product\.slug\}/);
});

test('no raw currency price strings remain in cms blocks or related accessories', () => {
  assert.doesNotMatch(read('../src/components/cms-blocks.tsx'), /\$\{p\.currency\} \$\{p\.unitPrice\}|\.currency\} \{.*\.unitPrice\}/);
  assert.doesNotMatch(read('../src/app/[locale]/e-bikes/[slug]/page.tsx'), /price\.currency\} \$\{price\.unitPrice\}/);
});

test('collection cards link to the real purchase anchor', () => {
  const cards = read('../src/components/collection-cards.tsx');
  assert.doesNotMatch(cards, /#purchase-controls/);
  assert.match(cards, /#product-purchase/);
});

test('services FAQ has anchors and accordion aria wiring', () => {
  const view = read('../src/app/[locale]/services/services-view.tsx');
  assert.match(view, /id="faq"/);
  assert.match(view, /id="contact"/);
  assert.match(view, /aria-expanded=\{isOpen\}/);
  assert.match(view, /aria-controls=\{`services-faq-panel-\$\{idx\}`\}/);
  assert.match(view, /setActiveTab\(idx\); setOpenFaq\(null\)/);
});

test('footer guarantees main-page links and keeps legal links publication-gated', () => {
  const shell = read('../src/components/site-shell-frame.tsx');
  assert.match(shell, /missingEssentialLinks/);
  assert.match(shell, /#model-comparison/);
  assert.match(shell, /services#faq/);
  assert.match(shell, /copy\.legal\.filter\(\(\[slug\]\) => publishedLegalPaths\.has/);
});
