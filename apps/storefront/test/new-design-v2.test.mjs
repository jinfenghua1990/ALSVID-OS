import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  V2_MODELS,
  classicHomePath,
  classicProductPath,
  lowestPrice,
  pickCoreSpecs,
  resolveV2Model,
  v2HomePath,
  v2ProductPath,
} from '../src/lib/v2-models.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('v2 covers exactly the four models with canonical slugs and aliases', () => {
  assert.deepEqual(V2_MODELS.map((m) => m.name), ['A1', 'L1', 'A1 Ultra', 'L1 Pro']);
  assert.equal(resolveV2Model('carbon-e-bike-klapprad-a1')?.key, 'a1');
  assert.equal(resolveV2Model('a1')?.key, 'a1');
  assert.equal(resolveV2Model('l1')?.key, 'l1');
  assert.equal(resolveV2Model('a1-ultra')?.key, 'a1Ultra');
  assert.equal(resolveV2Model('l1-pro')?.slug, 'carbon-e-bike-klapprad-mittelmotor-l1-pro');
  assert.equal(resolveV2Model('unknown-bike'), null);
  assert.equal(resolveV2Model(''), null);
  // 颜色真相：A1 Ultra 灰紫 KV、L1 Pro 紫色 hero，不用绿色 X9
  assert.match(V2_MODELS[2].heroImage, /a1-ultra-europe-street-kv/);
  assert.match(V2_MODELS[3].heroImage, /hero-purple/);
  for (const model of V2_MODELS) {
    for (const locale of ['de', 'en', 'zh']) assert.ok(model.tagline[locale].length > 3);
  }
});

test('v2 routes coexist with classic routes, never overwrite them', () => {
  assert.equal(v2HomePath('de'), '/de/v2');
  assert.equal(v2ProductPath('en', 'carbon-e-bike-klapprad-a1'), '/en/v2/e-bikes/carbon-e-bike-klapprad-a1');
  assert.equal(classicHomePath('zh'), '/zh');
  assert.equal(classicProductPath('de', 'x'), '/de/e-bikes/x');
  // 原版路由文件仍在，新版是新增文件
  for (const path of [
    'src/app/[locale]/page.tsx',
    'src/app/[locale]/e-bikes/[slug]/page.tsx',
    'src/app/[locale]/v2/page.tsx',
    'src/app/[locale]/v2/e-bikes/[slug]/page.tsx',
  ]) {
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
  }
  const v2Home = read('src/app/[locale]/v2/page.tsx');
  const v2Product = read('src/app/[locale]/v2/e-bikes/[slug]/page.tsx');
  // 设计预览期 noindex + canonical 指回原版，不抢收录
  assert.match(v2Home, /index: false/);
  assert.match(v2Product, /index: false/);
  assert.match(v2Product, /permanentRedirect/);
  assert.match(v2Product, /notFound\(\)/);
});

test('core specs and price only come from published data', () => {
  assert.deepEqual(pickCoreSpecs(undefined), []);
  assert.deepEqual(
    pickCoreSpecs([
      { label: 'Weight', value: '14.5 kg' },
      { label: 'Frame', value: 'Carbon' },
      { label: 'Weight', value: '15 kg' },
      { label: 'Long', value: 'x'.repeat(40) + ' 1' },
      { label: 'Motor', value: '250 W' },
    ]),
    [
      { label: 'Weight', value: '14.5 kg' },
      { label: 'Motor', value: '250 W' },
    ],
  );
  assert.equal(lowestPrice(undefined), null);
  assert.equal(lowestPrice([{ currency: 'EUR', unitPrice: '0' }]), null);
  assert.deepEqual(
    lowestPrice([
      { currency: 'EUR', unitPrice: '2999.00' },
      { currency: 'EUR', unitPrice: '2499.00' },
    ]),
    { currency: 'EUR', unitPrice: '2499.00' },
  );
});

test('v2 design language: full-bleed photo, capsule CTA, big numbers, sticky bar', () => {
  const css = read('src/components/v2/v2.css');
  const home = read('src/components/v2/v2-home.tsx');
  const product = read('src/components/v2/v2-product.tsx');
  assert.match(css, /\.v2-hero\{[^}]*min-height:min\(94svh/);
  assert.match(css, /\.v2-cta\{[^}]*border-radius:999px/);
  assert.match(css, /\.v2-stat strong\{[^}]*clamp\(40px,5\.4vw,76px\)/);
  assert.match(css, /@media \(max-width:900px\)/);
  // 首页顺序：hero → 四款 → 大数字 → 场景 → 视频
  const order = ['v2-hero', 'v2-models', 'v2-stats', 'v2-scenes', 'v2-video'].map((cls) => home.indexOf(`className="${cls}"`));
  assert.ok(order.every((i) => i >= 0), order.join(','));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  // 产品页复用真实询价链路与粘性购买栏，不冒充在线支付
  assert.match(product, /CartActions/);
  assert.match(product, /StickyPurchaseBar/);
  assert.match(product, /ProductGallery/);
  assert.doesNotMatch(home + product, /amflow|dji/i);
});
