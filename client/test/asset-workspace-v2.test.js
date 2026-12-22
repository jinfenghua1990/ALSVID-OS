import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('obsolete V1 AssetLibrary.jsx is removed and V2 matches visual layout with real modules', async t => {
  assert.equal(existsSync('src/pages/AssetLibrary.jsx'), false, 'AssetLibrary.jsx should be deleted after migration to V2');

  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  t.after(() => vite.close());

  const modules = await Promise.all([
    vite.ssrLoadModule('/src/pages/AssetWorkspaceV2.jsx'),
    vite.ssrLoadModule('/src/pages/CatalogAdminPage.jsx'),
    vite.ssrLoadModule('/src/pages/MarketingCenterPage.jsx'),
    vite.ssrLoadModule('/src/pages/CreateVehicleWizard.jsx'),
    vite.ssrLoadModule('/src/pages/ProductDesignPanels.jsx'),
    vite.ssrLoadModule('/src/pages/StorefrontListingsAdmin.jsx'),
    vite.ssrLoadModule('/src/pages/CmsPageManager.jsx'),
  ]);
  for (const mod of modules) assert.ok(mod);

  const AssetWorkspaceV2 = modules[0].default;
  const html = renderToStaticMarkup(React.createElement(AssetWorkspaceV2, {
    active: true,
    user: { role: 'admin', username: 'admin' },
    standalone: true,
  }));
  assert.ok(html.includes('素材资产中心 V2.0'));
  assert.ok(html.includes('上传新素材'));
  assert.ok(html.includes('批量管理'));
  assert.ok(html.includes('待关联 / 待审核'));
  assert.ok(html.includes('车型与资产目录'));
  assert.ok(html.includes('主数据同步'));
  assert.ok(html.includes('通用素材'));
  assert.ok(html.includes('品牌资产'));
  assert.ok(html.includes('证书资料'));
  assert.ok(html.includes('透明底图'));
  assert.ok(html.includes('场景图'));
  assert.ok(html.includes('全部来源'));
  assert.ok(html.includes('原始素材'));
  assert.ok(html.includes('AI 生成'));
  assert.ok(html.includes('按引用位置筛选'));
  assert.ok(html.includes('未被引用'));
  assert.ok(html.includes('aw2-root--standalone'));
  assert.equal(html.includes('数据库真实目录'), false, 'should not clutter sidebar with raw flat folders list');
  assert.equal(html.includes('德国ABE/欧盟EN15194'), false, 'should not contain hardcoded mockup cert description');
  assert.equal(html.includes('20寸轻量化折叠电助力'), false, 'should not contain hardcoded mockup bike description');

  const scopedHtml = renderToStaticMarkup(React.createElement(AssetWorkspaceV2, {
    active: true,
    user: { role: 'admin', username: 'admin' },
    embedded: true,
    fixedProductId: 'p-a1',
    fixedProductName: 'ALSVID A1 E-Bike',
    initialView: 'original',
    title: '车型原始素材库',
  }));
  assert.ok(scopedHtml.includes('车型原始素材库'));
  assert.ok(scopedHtml.includes('ALSVID A1 E-Bike'));
});
