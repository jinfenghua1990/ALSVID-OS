const assert = require('node:assert/strict');
const { test } = require('node:test');

const { readApp } = require('./_layout');

test('统一装修工作台将模块、语言和商品上下文交给对应二级编辑器', () => {
  const workspace = readApp('client', 'src', 'pages', 'UnifiedDesignWorkspace.jsx');
  const catalog = readApp('client', 'src', 'pages', 'CatalogAdminPage.jsx');
  const app = readApp('client', 'src', 'App.jsx');
  const editor = readApp('client', 'src', 'pages', 'UnifiedDesignEditor.jsx');

  assert.ok(workspace.includes("onOpenEditor?.(moduleId, locale, page === 'detail' ? slug : undefined)"));
  assert.ok(!workspace.includes('window.open(editUrl'));
  const publishHandler = workspace.slice(workspace.indexOf('const handlePublishModule'), workspace.indexOf('const editModule'));
  assert.ok(publishHandler.indexOf('if (module.editor)') < publishHandler.indexOf('setContentReviewPage(targetRow)'));
  assert.doesNotMatch(publishHandler, /api\.publishCmsPage/);
  assert.ok(publishHandler.includes('editModule(module)'));
  assert.match(catalog, /<UnifiedDesignWorkspace\b[^>]*onOpenEditor=\{onOpenDesignEditor\}/);
  assert.match(app, /setView\(\{type:'design-module-editor',id:moduleId\+':'\+locale,moduleId,locale,slug/);
  assert.ok(editor.includes("module?.editor==='catalog-layout'"));
  assert.ok(editor.includes("module?.editor==='homepage-block'"));
  assert.ok(editor.includes("module?.editor==='product-listing'"));
});

test('店铺装修直接打开四个独立工作区，页面管理的首页入口复用首页装修', () => {
  const app = readApp('client', 'src', 'App.jsx');
  const catalog = readApp('client', 'src', 'pages', 'CatalogAdminPage.jsx');
  const nav = app.split('const SHOP_NAV = [')[1].split('const SHOP_SECTION_TITLES')[0];
  const decoration = nav.split("title: '店铺装修'")[1].split("title: '站点管理'")[0];
  assert.deepEqual([...decoration.matchAll(/key: '([^']+)'/g)].map(match => match[1]), ['home-design', 'listing-design', 'product-design', 'public-design']);
  assert.match(catalog, /if \(section === 'home-design'\) return[\s\S]*?<StorefrontBuilderAdmin\b/);
  assert.match(catalog, /if \(section === 'product-design'\) return <ProductModuleWorkspace\b/);
  assert.ok(catalog.includes("onOpenHomeBuilder={()=>onSectionChange?.('home-design')}"));
  assert.ok(!catalog.includes("setPageView('builder')"));
  assert.match(catalog, /section === 'listing-design'.*scope="listing"/);
  assert.match(catalog, /section === 'public-design'.*scope="public"/);
  assert.match(app, /section:page\.returnSection\|\|'unified-design'/);
});
