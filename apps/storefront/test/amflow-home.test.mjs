import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const showcase = read('src/components/model-showcase.tsx');
const globals = read('src/app/globals.css');

test('home block 1: full-bleed hero, tiles, stats, scenes, video in order', () => {
  const order = ['showcase-hero', 'showcase-models', 'showcase-stats', 'showcase-scenes', 'showcase-video']
    .map((cls) => showcase.indexOf(`className="${cls}"`));
  assert.ok(order.every((i) => i >= 0), order.join(','));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  // 四款车型与原详情链路不变
  for (const slug of ['klapprad-a1', 'klapprad-l1', 'klapprad-a1-ultra', 'mittelmotor-l1-pro']) {
    assert.match(showcase, new RegExp(slug));
  }
  // hero 用欧洲街道全幅图，场景用现有 KV，不引入外部品牌素材
  assert.match(showcase, /a1-ultra-europe-street-kv-4k\.jpg/);
  assert.doesNotMatch(showcase, /amflow|dji/i);
});

test('big numbers only use published common specs, no price invented', () => {
  for (const value of ['20″', '250 W', '25 km/h', '14,5 kg', '14.5 kg']) {
    assert.match(showcase, new RegExp(value.replace('.', '\\.')));
  }
  assert.doesNotMatch(showcase, /€|\$\s?\d|EUR/);
  // 重量标注「起/ab/from」，不冒充全系同一重量
  assert.match(showcase, /ab 14,5 kg/);
  assert.match(showcase, /from 14\.5 kg/);
});

test('minimal white nav/footer, single action color, capsule CTA', () => {
  assert.match(globals, /--action:#7bc638/);
  assert.match(globals, /\.site-header\.site-header--dark-theme\{background:rgba\(255,255,255,\.92\)/);
  assert.match(globals, /\.site-footer\.site-footer--dark-theme\{background:var\(--tile\)/);
  assert.match(globals, /\.button\{border-radius:999px/);
  assert.match(globals, /\.showcase-hero\{position:relative;[^}]*min-height:min\(92svh,880px\)/);
  assert.match(globals, /\.showcase-model-grid\{grid-template-columns:repeat\(2/);
  assert.match(globals, /@media \(max-width:640px\)\{\s*\.showcase-model-grid\{grid-template-columns:1fr\}/);
});
