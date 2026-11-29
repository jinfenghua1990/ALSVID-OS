const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const read = (...parts) => fs.readFileSync(path.join(__dirname, '..', '..', ...parts), 'utf8');

test('统一装修工作台将模块、语言和商品上下文交给对应二级编辑器', () => {
  const workspace = read('client', 'src', 'pages', 'UnifiedDesignWorkspace.jsx');
  const catalog = read('client', 'src', 'pages', 'CatalogAdminPage.jsx');
  const app = read('client', 'src', 'App.jsx');
  const editor = read('client', 'src', 'pages', 'UnifiedDesignEditor.jsx');

  assert.ok(workspace.includes("onOpenEditor?.(moduleId, locale, page === 'detail' ? slug : undefined)"));
  assert.ok(!workspace.includes('window.open(editUrl'));
  const publishHandler = workspace.slice(workspace.indexOf('const handlePublishModule'), workspace.indexOf('const editModule'));
  assert.ok(publishHandler.indexOf('if (module.editor)') < publishHandler.indexOf('setContentReviewPage(targetRow)'));
  assert.doesNotMatch(publishHandler, /api\.publishCmsPage/);
  assert.ok(publishHandler.includes('editModule(module)'));
  assert.ok(catalog.includes('<UnifiedDesignWorkspace active={active} user={user} onOpenEditor={onOpenDesignEditor}/>'));
  assert.ok(app.includes("setView({type:'design-module-editor',id:moduleId+':'+locale,moduleId,locale,slug})"));
  assert.ok(editor.includes("module?.editor==='catalog-layout'"));
  assert.ok(editor.includes("module?.editor==='homepage-block'"));
  assert.ok(editor.includes("module?.editor==='product-listing'"));
});
