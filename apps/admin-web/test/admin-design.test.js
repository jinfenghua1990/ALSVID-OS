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

test('phase2: per-domain panels, tables, forms, empty states unified', () => {
  for (const sel of ['.app .prod-head__eyebrow', '.app .padmin-panel', '.app .pow-card',
    '.app .metric-card strong', '.app .notice.warn', '.app .table thead th',
    '.app .ck-empty', '.app td.hint', '.app .form-grid > label',
    '.app input[type="number"]', '.app .btn:disabled', '.app .ck-btn.is-primary',
    '.app .pc-btn-create', '.app .status-badge.on i', '.app .prod-modal__body']) {
    assert.ok(css.includes(sel), `missing ${sel}`);
  }
  assert.ok(css.includes('position: sticky; top: 0'));
});

test('per-domain sweep: onclick buttons carry type, no empty placeholders', async () => {
  const { readdirSync } = await import('node:fs');
  // 客户面页面不属于 Admin 逐域范围
  const customerFacing = new Set(['A1UltraImmersiveStory.jsx', 'CatalogCart.jsx',
    'CatalogCheckout.jsx', 'CatalogOrders.jsx', 'CatalogPage.jsx', 'CatalogReturns.jsx',
    'CatalogReview.jsx', 'CmsPublicPage.jsx', 'DealerApplicationForm.jsx',
    'DealerPartnershipPage.jsx', 'HomeRoute.jsx', 'PortalLoginScene.jsx',
    'PortalPage.jsx', 'PublicLocationsPage.jsx', 'SupplierPortalPage.jsx', 'cms-blocks.jsx']);
  const files = readdirSync(new URL('../src/pages/', import.meta.url))
    .filter(f => f.endsWith('.jsx') && !customerFacing.has(f));
  assert.ok(files.length > 60);
  for (const f of files) {
    const src = read(`../src/pages/${f}`);
    assert.ok(!/<p className="hint"\s*\/>/.test(src), `${f}: empty hint placeholder`);
    assert.ok(!/<h2\s*\/>/.test(src), `${f}: empty h2 placeholder`);
    assert.ok(!/&&\s*\}/.test(src) && !/(?<![(\w/])\?\s*:/.test(src), `${f}: broken ternary from placeholder removal`);
    // 带 onClick 的按钮必须显式 type，避免在表单内误触发提交
    let i = 0;
    while ((i = src.indexOf('<button', i)) >= 0) {
      let k = i + 7, depth = 0, quote = null;
      while (k < src.length) {
        const c = src[k];
        if (quote) { if (c === quote && src[k - 1] !== '\\') quote = null; }
        else if ('"\'`'.includes(c)) quote = c;
        else if (c === '{') depth++;
        else if (c === '}') depth--;
        else if (c === '>' && depth === 0) break;
        k++;
      }
      const tag = src.slice(i, k + 1);
      if (tag.includes('onClick')) assert.ok(/\btype\s*=/.test(tag), `${f}: button without type: ${tag.slice(0, 80)}`);
      i = k + 1;
    }
  }
});

test('per-domain short copy: verbose explanations removed, meaning kept', () => {
  const gone = {
    '../src/pages/FinancePage.jsx': '系统不会自动生成应收应付，也不会自动核销',
    '../src/pages/PaymentProviders.jsx': '与浏览器是否跳到成功页无关',
    '../src/pages/SalesOrderPage.jsx': '提交后系统自动判定履约路径',
    '../src/pages/WarehouseLogisticsPage.jsx': '入库不是搬货，出库不是拣货',
    '../src/pages/PortalAdminPage.jsx': '经销企业、订货对账与退货已迁至',
    '../src/pages/VehicleAssetPage.jsx': '按 VIN 逐台追踪「这台车算谁的」',
    '../src/pages/CreateVehicleWizard.jsx': '也是前台唯一的商品入口',
  };
  for (const [file, text] of Object.entries(gone)) {
    assert.ok(!read(file).includes(text), `${file} still verbose: ${text}`);
  }
  assert.ok(read('../src/pages/FinancePage.jsx').includes('手工登记/核销，不自动生成'));
  assert.ok(read('../src/pages/PaymentProviders.jsx').includes('以回调验签+付清为准'));
});
