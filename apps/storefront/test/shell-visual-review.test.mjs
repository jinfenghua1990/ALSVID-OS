import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('shell visual review uses the real three page renderers and returns no confirmation on a rendering error', () => {
  const preview = read('app/(misc)/design-preview/page.tsx');
  assert.match(preview, /return Home\(\{ params \}\)/);
  assert.match(preview, /return ProductPage\(\{ params/);
  assert.match(preview, /return CartRoute\(\{ params/);
  assert.match(preview, /if \(!product\) throw/);
  assert.match(preview, /未生成确认/);
  assert.match(preview, /<div inert data-shell-review-context=\{result.context\}>/);
  assert.match(preview, /<ShellReviewConfirm[^\n]+context=\{result.context\}/);
});

test('cart preview cannot initialize customer cart state; product preview skips analytics and home skips draft cookies', () => {
  assert.match(read('app/[locale]/cart/page.tsx'), /visualOnly=\{isShellReviewVisualOnly\(\)\}/);
  assert.match(read('components/cart-actions.tsx'), /const load = async \([^)]*\) => \{\s*if \(visualOnly\) return;/);
  assert.match(read('app/[locale]/e-bikes/[slug]/page.tsx'), /<ProductPurchaseSection[^\n]+preview=\{shellVisualOnly\}/);
  assert.match(read('components/product-purchase-section.tsx'), /!preview && <ProductViewTracker/);
  assert.match(read('app/[locale]/page.tsx'), /!isShellReviewVisualOnly\(\) && \(await draftMode\(\)\)/);
});
