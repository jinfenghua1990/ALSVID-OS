import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const css = read('../src/admin-design.css');
const main = read('../src/main.jsx');
const builder = read('../src/pages/StorefrontBuilderAdmin.jsx');
const orders = read('../src/pages/StorefrontOrdersAdmin.jsx');

test('admin design system is loaded after base styles and scoped to .app', () => {
  assert.ok(main.indexOf("import './styles.css'") < main.indexOf("import './admin-design.css'"));
  assert.ok(main.indexOf("import './admin-dark-neutral.css'") < main.indexOf("import './admin-design.css'"));
  for (const sel of ['.app .btn.primary', '.app .card', '.app .table th', '.app .shop-empty',
    '.app .shop-grid__tab.is-active', '.app .storefront-editor__actiongroup',
    '.side__item.is-active', '.alsvid-topbar__item', '@media (max-width: 900px)',
    'prefers-reduced-motion']) {
    assert.ok(css.includes(sel), `missing ${sel}`);
  }
  // 单一行动色走 --acc 变量，绿/蓝主题共用同一套规则
  assert.ok(css.includes('var(--acc-strong)'));
  assert.ok(css.includes('html[data-accent="blue"]'));
});

test('decoration and orders keep short labels instead of explanatory sentences', () => {
  for (const gone of ['拖拽模块、编辑文字图片和样式', '客户还在等回音', '还没有官网订单',
    '发布到官网首页</button>', 'className="hint" />']) {
    assert.ok(!builder.includes(gone) && !orders.includes(gone), `verbose copy remains: ${gone}`);
  }
  assert.ok(builder.includes('>发布</button>'));
  assert.ok(orders.includes('待报价 <b>'));
});

test('workspace tabs: sticky solid bar, dedupe by title, breadcrumb', () => {
  const app = read('../src/App.jsx');
  assert.ok(css.includes('.app .workspace-tabs'));
  assert.ok(css.includes('backdrop-filter: saturate(1.4) blur(10px)'));
  assert.ok(!css.includes('.app .workspace-tabs { background: transparent'));
  assert.ok(app.includes('dedupeWorkspaces'));
  assert.ok(app.includes('page-crumb__title'));
  assert.ok(app.includes('scrollIntoView'));
  assert.ok(css.includes('.page-crumb__title'));
});

test('danger is red, success green is split from accent, gray text is darker', () => {
  assert.ok(css.includes('--ds-danger: #c0392b'));
  assert.ok(css.includes('--ds-ok: #0b7a55'));
  assert.ok(css.includes('.app .btn.danger-solid'));
  assert.ok(css.includes('.app .shop-badge.is-ok'));
  assert.ok(css.includes('--text-sub: #4f5b6a'));
  // 次按钮悬停不再变绿
  assert.ok(!css.includes('.app .btn:hover:not(:disabled) { border-color: var(--acc-line)'));
  assert.ok(builder.includes('className="btn danger" type="button" onClick={unpublishLayout}'));
  assert.ok(orders.includes('shop-link is-danger'));
  assert.ok(orders.includes("ok('确认取消', true)"));
});

test('builder: block previews, canvas selection, chinese short style labels', () => {
  assert.ok(builder.includes('BLOCK_MEDIA'));
  assert.ok(builder.includes('media: BLOCK_MEDIA.hero'));
  assert.ok(builder.includes("display: '显示'"));
  assert.ok(builder.includes("'flex-direction': '方向'"));
  assert.ok(builder.includes('is-selected-chip'));
  assert.ok(css.includes('.gjs-highlighter-sel'));
  assert.ok(css.includes('.gjs-block-media'));
  assert.ok(css.includes('position: sticky; top: 46px'));
});

test('orders: relative date, summary bar, column widths', () => {
  assert.ok(orders.includes('stampShort'));
  assert.ok(orders.includes('今天 ${time}'));
  assert.ok(orders.includes('width: 168'));
  assert.ok(css.includes('.app .shop-tips--error'));
  assert.ok(!css.includes('background: #f2f8ff'));
});
