import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const globals = read('src/app/globals.css');
const homeModule = read('src/website/_components/home/original-home.module.css');

function luminance(hex) {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('snapshot eyebrow is readable on light sections, stays light on dark dealer block', () => {
  assert.match(globals, /\.home-route-layout \[class\*="_eyebrow"\]\{color:#4f6157/);
  assert.match(globals, /\[class\*="_dealer"\] \[class\*="_eyebrow"\]\{color:#c5c8c4\}/);
  // 旧色 #c5c8c4 在浅底 #edefeb 上仅 1.46:1；新色须过 WCAG AA 正文 4.5:1
  assert.ok(contrast('#c5c8c4', '#edefeb') < 2);
  assert.ok(contrast('#4f6157', '#edefeb') >= 4.5, contrast('#4f6157', '#edefeb'));
  assert.ok(contrast('#c5c8c4', '#101719') >= 4.5);
  // 源头模块同步修正，避免未来快照复发
  assert.match(homeModule, /\.eyebrow \{ color: #4f6157/);
  assert.match(homeModule, /\.hero \.eyebrow, \.feature \.eyebrow, \.dealer \.eyebrow \{ color: #c5c8c4; \}/);
});

test('dark footer small text meets AA contrast', () => {
  assert.match(globals, /site-footer--dark-theme \.site-footer-bottom[^{]*\{color:#93a3ad\}/);
  assert.ok(contrast('#93a3ad', '#0d1217') >= 4.5, contrast('#93a3ad', '#0d1217'));
  assert.ok(contrast('#a7b6c0', '#0d1217') >= 4.5);
});

test('buttons and cards share one visual language', () => {
  assert.match(globals, /\.button\{align-items:center;justify-content:center;gap:8px;min-height:48px;font-size:14px/);
  assert.match(globals, /\.button:hover:not\(\.secondary\)\{background:#2e694e\}/);
  assert.match(globals, /\.product-card\{border-radius:var\(--radius-card\)/);
  assert.match(globals, /\.account-panel,\.account-card[^{]*\{border-radius:16px/);
  assert.match(globals, /--color-text-muted:#66716b;--muted:#66716b;--line:#e2e2da/);
});

test('heading hierarchy and homepage section rhythm are tightened', () => {
  assert.match(globals, /\.hero h1,\.content-page h1\{font-size:clamp\(34px,5vw,58px\)/);
  assert.match(globals, /\.showcase-models\{padding-top:clamp\(12px,2\.5vw,32px\)/);
  assert.match(globals, /\.showcase-video\{padding-top:clamp\(12px,2\.5vw,32px\)/);
  // 快照区块后缀匹配，不得误伤 _service-item 等子元素
  assert.match(globals, /\[class\$="_section"\],\.home-route-layout \[class\$="_fold"\],\.home-route-layout \[class\$="_service"\]/);
  assert.doesNotMatch(globals, /\[class\*="_service"\]\{padding/);
});

test('brand/dealers/services inline palette matches site ink and accent', () => {
  for (const file of [
    'src/app/[locale]/brand/brand-view.tsx',
    'src/app/[locale]/dealers/dealers-view.tsx',
    'src/app/[locale]/services/services-view.tsx',
  ]) {
    const source = read(file);
    assert.doesNotMatch(source, /#059669|#10b981|#34d399|#111827/i, file);
  }
  // 强调绿在白底与白字在强调绿上均须过 AA（旧 #059669/#10b981 分别为 3.77/2.54）
  assert.ok(contrast('#2e694e', '#ffffff') >= 4.5);
  assert.ok(contrast('#ffffff', '#2e694e') >= 4.5);
  assert.ok(contrast('#9edb44', '#141a17') >= 4.5);
});
