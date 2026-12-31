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
