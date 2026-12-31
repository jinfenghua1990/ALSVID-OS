import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const component = read('../src/components/support-consult.tsx');
const shell = read('../src/components/site-shell-frame.tsx');
const proxy = read('../src/app/api/[...path]/route.ts');
const css = read('../src/app/globals.css');
const desk = read('../../admin-api/support-desk.js');

test('support consult is mounted site-wide with trilingual copy', () => {
  assert.match(shell, /<SupportConsult locale=\{lang\} \/>/);
  for (const locale of ['de', 'en', 'zh']) {
    assert.match(component, new RegExp(`\\n  ${locale}: \\{`), `${locale} copy missing`);
  }
  // 三语关键文案齐备：胶囊、发送、成功
  for (const text of ['Beratung', 'Chat', '咨询', 'Senden', 'Send', '发送', 'Erhalten!', 'Received!', '已收到！']) {
    assert.ok(component.includes(text), `copy missing: ${text}`);
  }
});

test('support consult posts contact + message to the visitor endpoint', () => {
  assert.match(component, /fetch\('\/api\/support\/visitor'/);
  assert.match(component, /method: 'POST'/);
  // 后端契约字段：contact 与 text 必填，name/subject 可选
  for (const field of ['name:', 'contact:', 'subject:', 'text:']) {
    assert.ok(component.includes(field), `payload field missing: ${field}`);
  }
  assert.match(component, /contactLooksValid/);
  assert.match(component, /status === 'success'/);
  assert.match(component, /shortId/);
  assert.match(component, /response\.status === 429/);
});

test('proxy allows only the public visitor endpoint, not support admin APIs', () => {
  const publicBlock = proxy.match(/const PUBLIC_RULES: Rule\[\] = \[([\s\S]*?)\];/);
  assert.ok(publicBlock, 'PUBLIC_RULES must exist');
  const rules = [...publicBlock[1].matchAll(/\{\s*method:\s*'([A-Z]+)',\s*pattern:\s*(\/.*?\/)\s*\}/g)]
    .map((m) => ({ method: m[1], pattern: new RegExp(m[2].slice(1, -1)) }));
  const allows = (method, pathname) => rules.some((r) => r.method === method && r.pattern.test(pathname));
  assert.equal(allows('POST', '/api/support/visitor'), true);
  for (const [method, pathname] of [
    ['GET', '/api/support/visitor'],
    ['GET', '/api/support/conversations'],
    ['POST', '/api/support/conversations'],
    ['POST', '/api/support/feishu/callback'],
    ['POST', '/api/support/feishu/test'],
    ['POST', '/api/support/visitor/extra'],
  ]) {
    assert.equal(allows(method, pathname), false, `${method} ${pathname} must stay blocked`);
  }
});

test('visitor rate limit is bucketed per visitor, not per proxy IP', () => {
  assert.match(proxy, /x-alsvid-visitor-key/);
  assert.match(proxy, /createHash\('sha256'\)/);
  assert.match(desk, /x-alsvid-visitor-key/);
  assert.match(desk, /\[a-f0-9\]\{64\}/);
});

test('floating capsule avoids the sticky purchase bar and compare dock', () => {
  assert.match(css, /\.support-consult__fab\{position:fixed/);
  assert.match(css, /border-radius:999px/);
  assert.match(css, /body:has\(\.sticky-purchase-bar\.is-visible\) \.support-consult__fab/);
  assert.match(css, /body:has\(\.compare-dock\) \.support-consult__fab/);
  assert.match(css, /\.support-consult__panel\{position:fixed/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{\s*\n\s*\.support-consult__fab/);
});
