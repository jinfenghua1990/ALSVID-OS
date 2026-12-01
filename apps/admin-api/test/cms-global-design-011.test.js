/**
 * WEB-011 验证测试：全局装修与设计系统
 * 验收目标：
 * 1. globals.css 声明标准设计令牌（--font-sans, --color-primary, --color-border, --radius 等）
 * 2. layout.tsx 集中渲染 Header、Footer、法律导航
 * 3. 响应式布局：PC / 平板 / 手机端断点规则完整（max-width: 720px）
 */

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

test('WEB-011: globals.css 声明集中设计系统令牌 (Design Tokens)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'app', 'globals.css'), 'utf-8');
  assert.ok(css.includes(':root'), '应包含 :root 设计令牌声明');
  assert.ok(css.includes('--color-primary:'), '应包含主色调令牌');
  assert.ok(css.includes('--color-border:'), '应包含边框颜色令牌');
  assert.ok(css.includes('--font-sans:'), '应包含全局字体令牌');
  assert.ok(css.includes('--color-bg:'), '应包含背景色令牌');
  assert.ok(css.includes('@media (max-width:720px)'), '应包含移动端断点');
});

test('WEB-011: storefront layout.tsx 集中管理 Header、Footer 与三语法律条款', () => {
  const layoutSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'app', '[locale]', 'layout.tsx'), 'utf-8');
  const previewSrc=fs.readFileSync(path.join(__dirname,'..','..','storefront','src','app','design-preview','page.tsx'),'utf-8');
  const shellSrc=fs.readFileSync(path.join(__dirname,'..','..','storefront','src','components','site-shell-frame.tsx'),'utf-8');
  assert.ok(layoutSrc.includes('<SiteShellFrame')&&previewSrc.includes('<SiteShellFrame'),'正式与审核预览使用同一个外壳');
  assert.ok(shellSrc.includes('<SiteHeader'), '集中管理 SiteHeader 导航');
  assert.ok(shellSrc.includes('site-footer'), '集中管理 site-footer 页脚');
  assert.ok(shellSrc.includes('impressum'), '包含三语法定信息 (impressum)');
  assert.ok(shellSrc.includes('datenschutz'), '包含三语法定信息 (datenschutz)');
  assert.ok(shellSrc.includes('agb'), '包含三语法定信息 (agb)');
});

test('WEB-011: G02 桌面保留三项主导航，辅助入口在移动菜单，语言与账户可访问', () => {
  const headerSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'components', 'site-header.tsx'), 'utf-8');
  const mobileMenuSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'components', 'mobile-site-menu.tsx'), 'utf-8');
  const localeSwitcherSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', 'components', 'locale-switcher.tsx'), 'utf-8');
  const desktopNav = headerSrc.match(/const navItems = \[([\s\S]*?)\n  \];/)?.[1] || '';
  assert.equal((desktopNav.match(/\{ label:/g) || []).length, 3, '桌面主导航恰有三项');
  assert.ok(desktopNav.includes("{ label: t.models, href: `/${locale}/e-bikes` }"), '车型入口指向整车列表');
  assert.ok(desktopNav.includes("{ label: t.dealers, href: `/${locale}/dealers` }"), '桌面主导航包含全球经销商');
  assert.ok(desktopNav.includes("{ label: t.story, href: `/${locale}/brand` }"), '桌面主导航包含品牌故事');
  assert.ok(!desktopNav.includes('t.service'), '车主服务不作为第四个桌面主导航入口');
  assert.ok(headerSrc.includes("{ label: t.service, href: `/${locale}/services` }"), '车主服务入口保留在移动菜单');
  assert.ok(headerSrc.includes("{ label: t.ride, href: `/${locale}/test-ride` }"), '试骑预约入口保留在移动菜单');
  assert.ok(mobileMenuSrc.includes('usePathname()') && mobileMenuSrc.includes("removeAttribute('open')"), '路由切换后移动菜单自动收起');
  assert.ok(headerSrc.includes('className="site-header__account-link"'), '右侧包含消费者账户入口');
  assert.ok(localeSwitcherSrc.includes('<summary aria-label={locale ==='), '语言切换按钮有可访问名称');
  assert.ok(localeSwitcherSrc.includes('<Link key={lang} href={targetPath} lang={lang} aria-label={languageNames[lang]}'), '每个语言切换链接有可访问名称');
  assert.ok(headerSrc.indexOf('className="locale-switch locale-switch--flags"') < headerSrc.indexOf('className="site-header__account-link"'), '右侧先显示语言入口');
  assert.ok(headerSrc.indexOf('className="site-header__account-link"') < headerSrc.indexOf('<CartNavLink'), '右侧购物袋位于账户入口之后');
});

test('WEB-011: G01/G02/G04 read published CMS shell in shared layout and report actual cache acknowledgement', () => {
  const source = name => fs.readFileSync(path.join(__dirname, '..', '..', 'storefront', 'src', ...name.split('/')), 'utf8');
  const header = source('components/site-header.tsx');
  const shell = source('components/site-shell-frame.tsx');
  const api = source('lib/alsvid-api.ts');
  const { readApp } = require('./_layout');
  const workspace = readApp('client', 'src', 'pages', 'UnifiedDesignWorkspace.jsx');
  assert.ok(header.includes('publishedHeaderLinks(navItems, config?.links, locale)'));
  assert.ok(header.includes('publishedNavItems.map') && header.includes('...publishedNavItems'));
  assert.ok(shell.includes('shell.announcement?.enabled') && shell.includes('config={shell.header}') && shell.includes('shell.footer?.groups'));
  assert.ok(api.includes("getPublishedJson<{siteShell?:SiteShellConfig}>"));
  assert.ok(workspace.includes("updated?.storefrontRevalidate?.ok ? '公共模块已发布"));
});

console.log('✅ WEB-011 验证通过');
