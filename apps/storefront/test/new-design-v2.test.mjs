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
  // 颜色真相：A1 Ultra 灰紫 KV、L1 Pro X5 紫 ALSVID 原图，不用绿色 X9
  assert.match(V2_MODELS[2].heroImage, /a1-ultra-europe-street-kv/);
  assert.equal(V2_MODELS[3].heroImage, '/products/l1-pro/hero-purple-alsvid.webp'); // l1pro-x5-purple-alsvid.webp 随仓库发布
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

test('v2 logo/colour/first-image/link fixes do not regress', () => {
  const models = read('src/lib/v2-models.ts');
  const copy = read('src/components/v2/v2-copy.ts');
  const css = read('src/components/v2/v2.css');
  const product = read('src/components/v2/v2-product.tsx');
  // 颜色/车型对版：不用 fc1 绿车充 A1、fc2 亮紫充 L1、hero-black 充 L1 Pro
  for (const model of V2_MODELS) assert.doesNotMatch(model.image + model.heroImage, /fc1\/side-hero|fc2\/side-studio|hero-black/);
  for (const model of V2_MODELS) {
    // 卡片图与首图同车同色（Ultra 卡片为同车侧面透明图、首图为街道 KV）
    if (model.key !== 'a1Ultra') assert.equal(model.image, model.heroImage, model.key);
    assert.equal(model.dark, false, model.key);
  }
  assert.equal(V2_MODELS[3].image, '/products/l1-pro/hero-purple-alsvid.webp');
  // A1/L1 卡片图与首图为素材库 public/published 的 ALSVID 原图，经同源
  // model-media 公开路由按素材 id 取图（a1-x7-black / l1-x8-blue，线上
  // 实测 200）。L1 Pro 同批素材 01a2d430-... 线上实测 404「素材不存在」，
  // 改随仓库发布 hero-purple-alsvid.webp，禁止再引用该破素材 id。
  // 旧 api.alsvidbike.com/api/media/originals 路由不存在，禁止回归。
  assert.deepEqual(
    [V2_MODELS[0].image, V2_MODELS[1].image, V2_MODELS[3].image],
    [
      '/api/public/model-media/01a2d42f-1586-726b-bb9f-c90a0de73ceb',
      '/api/public/model-media/01a2d42f-9acf-7e77-bfd6-1534c3708a0b',
      '/products/l1-pro/hero-purple-alsvid.webp',
    ],
  );
  for (const model of V2_MODELS) assert.doesNotMatch(model.image + model.heroImage, /api\.alsvidbike\.com|media\/originals|01a2d430-0828-7ae6-bfba-bd2b6c7e3c5c/);
  // 同源 /api/public/** 必须在 next/image localPatterns 放行，否则优化器 400 破图
  const nextConfig = read('next.config.ts');
  assert.match(nextConfig, /pathname: '\/api\/public\/\*\*'/);
  assert.doesNotMatch(nextConfig, /media\/originals/);
  // 首图防黑屏：目录/影棚原图 contain 浅底，摄影 KV 才 cover
  assert.deepEqual(V2_MODELS.map((m) => m.heroFit), ['contain', 'contain', 'cover', 'contain']);
  assert.match(product, /v2-product-hero--contain/);
  assert.match(css, /\.v2-product-hero--contain\{background:#f0f0ec\}/);
  assert.match(css, /\.v2-product-hero--contain \.v2-product-hero__media img\{object-fit:contain/);
  // 场景图不用黑底 studio KV，改车架 ALSVID 原图（浅底）
  assert.doesNotMatch(copy, /a1-ultra-studio-kv/);
  assert.match(copy, /a1-ultra-prototype-raw\.jpg/);
  // 链接 404：/v2 与 /[locale]/v2/e-bikes 有重定向落点，场景链接指向已存在路由
  for (const path of ['src/app/(misc)/v2/page.tsx', 'src/app/[locale]/v2/e-bikes/page.tsx', 'src/app/[locale]/brand/page.tsx', 'src/app/[locale]/e-bikes/page.tsx']) {
    assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
  }
  assert.match(read('src/app/(misc)/v2/page.tsx'), /permanentRedirect\('\/de\/v2'\)/);
  assert.match(read('src/app/[locale]/v2/e-bikes/page.tsx'), /permanentRedirect\(`\/\$\{locale\}\/v2#v2-models`\)/);
});

test('V2 only compares published EUR amounts and never guesses a currency', () => {
  const eur = { currency: 'EUR', unitPrice: '2299.00' };
  const excluded = [
    { currency: 'USD', unitPrice: '2200' },
    { currency: '', unitPrice: '1999' },
    { unitPrice: '10' },
    { currency: 'EUR', unitPrice: '1e2' },
    { currency: 'EUR', unitPrice: '0.001' },
  ];
  assert.deepEqual(lowestPrice([...excluded, eur]), eur);
  assert.equal(lowestPrice(excluded), null);
  assert.deepEqual(pickCoreSpecs([{ label: 'Offset', value: 0 }]), [{ label: 'Offset', value: '0' }]);
});

test('A1 Ultra static content requires an explicit missing product, never an outage', () => {
  for (const route of ['e-bikes', 'v2/e-bikes']) {
    const source = read('src/app/[locale]/' + route + '/[slug]/page.tsx');
    assert.match(source, /const staticData = productResult\.notFound &&/);
    assert.match(source, /!productResult\.available/);
  }
});
