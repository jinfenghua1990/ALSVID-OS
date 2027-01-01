import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../src/admin-design.css');
const builder = read('../src/pages/StorefrontBuilderAdmin.jsx');
const app = read('../src/App.jsx');

test('采购抽屉溢出：抽屉内表单按抽屉宽度两列、移动端单列、关闭态不可见', () => {
  assert.match(css, /\.drawer-panel__body \.form-grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /@media \(max-width: 640px\) \{[^}]*\.drawer-panel \{ width: 100vw; \}/s);
  assert.match(css, /\.drawer-panel \{[^}]*visibility: hidden;/s);
  assert.match(css, /\.drawer-panel\.is-open \{[^}]*visibility: visible;/s);
  assert.match(css, /\.drawer-panel__body \{ overflow-y: auto; overflow-x: hidden;/);
});

test('装修未保存误报：以已保存基线 html/css 判定，update 不再直接置 dirty', () => {
  assert.match(builder, /baselineRef = useRef\(null\)/);
  assert.match(builder, /editor\.on\('update', \(\) => \{ if \(initialLoadComplete\) syncDirty\(\); \}\)/);
  assert.ok(!builder.includes("if (initialLoadComplete) setDirty(true)"));
  assert.match(builder, /markClean\(editor, snapshot\.html, snapshot\.css\)/);
  // 译文/重命名不进 html/css，走 extraDirty，保存时清除
  assert.match(builder, /markExtraDirty\(\)/);
  assert.match(builder, /extraDirtyRef\.current = false;/);
});

test('装修齿轮菜单 Esc/点外部关闭，点菜单项也关闭', () => {
  assert.match(builder, /menuRef = useRef\(null\)/);
  assert.match(builder, /e\.key === 'Escape' && menuRef\.current\?\.open/);
  assert.match(builder, /!menuRef\.current\.contains\(e\.target\)/);
  assert.match(builder, /<details className="storefront-editor__menu" ref=\{menuRef\}/);
});

test('装修双预览合并：只剩一个「预览」，商城草稿预览收进齿轮菜单', () => {
  assert.equal((builder.match(/>预览 ↗<\/button>/g) || []).length, 1);
  assert.ok(!builder.includes('>预览</button>'));
  assert.match(builder, /onClick=\{openPreview\} disabled=\{!ready\} title="用当前编辑内容/);
  assert.match(builder, /onClick=\{previewOnStorefront\}[^>]*>商城草稿预览<\/button>/);
});

test('全局搜索能搜到客服台等页面入口', () => {
  assert.match(app, /PAGE_SEARCH_INDEX/);
  assert.match(app, /title: '客服台'.*view: \{ type: 'support-desk' \}/s);
  assert.match(app, /const searchPages = \(query, role\)/);
  assert.match(app, /pageResults\.map\(entry =>/);
  assert.match(app, /gotoPage\(entry\)/);
  // 有页面命中时不再报未找到
  assert.match(app, /pageResults\.length \? null : <div className="sr-empty"/);
  assert.match(app, /placeholder="全局搜索 页面 \/ SKU \/ 产品 \/ 颜色"/);
});

test('枚举中文化：客服台服务申请、SEO 同步、技术支持语言、供应商采购单、审计动作', () => {
  const support = read('../src/pages/SupportDeskPage.jsx');
  assert.match(support, /SERVICE_STATUS\[s\.status\] \|\| s\.status/);
  assert.ok(!support.includes('<td>{s.status}</td>'));
  const seo = read('../src/pages/SeoTrafficCenter.jsx');
  assert.match(seo, /SYNC_SOURCE\[row\.source\] \|\| row\.source/);
  assert.match(seo, /SYNC_STATUS\[row\.status\] \|\| row\.status/);
  const tech = read('../src/pages/TechSupportPage.jsx');
  assert.match(tech, /LOCALE\[e\.locale\] \|\| e\.locale/);
  const supplier = read('../src/pages/SupplierPortalPage.jsx');
  assert.match(supplier, /PO_STATUS\[order\.status\] \|\| order\.status/);
  assert.ok(!supplier.includes('<td>{order.status}</td>'));
  const audit = read('../src/pages/AuditPage.jsx');
  assert.match(audit, /ACTION_WORDS_EXTRA/);
  assert.match(audit, /support: '客服', conv: '会话'/);
  // 逐词翻译，未收录词不拖累整串裸英文
  assert.match(audit, /map\(part => ACTION_WORDS\[part\] \|\| part\)/);
  const procurement = read('../src/pages/ProcurementPage.jsx');
  assert.match(procurement, /countryLabel\[code\]/);
  assert.match(procurement, /OTHER:'其他'/);
});
