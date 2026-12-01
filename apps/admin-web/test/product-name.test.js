import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import {
  explicitShortName,
  deriveVehicleShortName,
  productShortName,
  productFullName,
} from '../src/product-name.js';

test('product-name helpers prioritize explicit shortName for vehicles and preserve full part names', () => {
  assert.equal(explicitShortName({ shortName: ' A1 Ultra ', specs: { _shortName: 'Old' } }), 'A1 Ultra');
  assert.equal(explicitShortName({ specs: { _shortName: 'L1 PRO' } }), 'L1 PRO');
  assert.equal(deriveVehicleShortName({ name: 'ALSVID A1 Ultra 20寸折叠电动自行车', model: 'A1' }), 'A1 Ultra');

  const vehicle = {
    id: 'v-1',
    kind: 'vehicle',
    model: 'A1',
    name: 'ALSVID 20寸城市轻便碳纤维电助力折叠自行车',
    specs: { _shortName: 'A1 City' },
  };
  assert.equal(productShortName(vehicle), 'A1 City');
  assert.equal(productFullName(vehicle), 'ALSVID 20寸城市轻便碳纤维电助力折叠自行车');

  const part = {
    id: 'p-1',
    kind: 'part',
    model: 'BRK',
    name: '液压油压碟刹总成（前轮 160mm）',
    specs: { _shortName: 'BRK-S' },
  };
  assert.equal(productShortName(part), '液压油压碟刹总成（前轮 160mm）');
});

test('admin product, shop, pricing, publication, and asset views render shortName cleanly', async t => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  t.after(() => vite.close());

  const [wizardMod, editorMod, listMod, shopMod, listingsMod, detailMod, priceMod, pubMod, assetMod, boardMod] = await Promise.all([
    vite.ssrLoadModule('/src/pages/CreateVehicleWizard.jsx'),
    vite.ssrLoadModule('/src/pages/EditorPage.jsx'),
    vite.ssrLoadModule('/src/pages/ListPage.jsx'),
    vite.ssrLoadModule('/src/pages/ShopProductList.jsx'),
    vite.ssrLoadModule('/src/pages/StorefrontListingsAdmin.jsx'),
    vite.ssrLoadModule('/src/pages/ProductDetailEditorDialog.jsx'),
    vite.ssrLoadModule('/src/pages/ProductPriceDialog.jsx'),
    vite.ssrLoadModule('/src/pages/PublicationDialog.jsx'),
    vite.ssrLoadModule('/src/pages/AssetWorkspaceV2.jsx'),
    vite.ssrLoadModule('/src/components/ProductionBoard.jsx'),
  ]);

  assert.ok(wizardMod.default && editorMod.EditorPage && listMod.ListPage);

  const wizardSource = readFileSync('src/pages/CreateVehicleWizard.jsx', 'utf8');
  const editorSource = readFileSync('src/pages/EditorPage.jsx', 'utf8');
  assert.ok(wizardSource.includes('车型简写'));
  assert.ok(editorSource.includes('车型简写'));

  const vehicle = {
    id: 'v-2',
    kind: 'vehicle',
    model: 'L1',
    name: 'ALSVID L1 城市低跨点碳纤维超长中文全称',
    specs: { _shortName: 'L1 City' },
    status: '启用',
    skus: [{ sku: 'L1-EBI-STD-BLK', color: 'BLK' }],
    images: [],
  };

  const shopHtml = renderToStaticMarkup(React.createElement(shopMod.default, {
    products: [vehicle],
    publishedIds: new Map(),
    user: { role: 'admin', username: 'admin' },
    onRefresh() {},
  }));
  assert.ok(shopHtml.includes('L1 City'), 'ShopProductList should display shortName');
  assert.ok(shopHtml.includes('title="ALSVID L1 城市低跨点碳纤维超长中文全称"'), 'ShopProductList should keep full name in tooltip');

  const listingsHtml = renderToStaticMarkup(React.createElement(listingsMod.default, {
    products: [vehicle],
    initialProductId: 'v-2',
    active: false,
  }));
  assert.ok(listingsHtml.includes('L1 City'), 'StorefrontListingsAdmin option should display shortName');
  assert.equal(listingsHtml.includes('<option value="v-2">ALSVID L1'), false, 'option text should use shortName');

  const detailHtml = renderToStaticMarkup(React.createElement(detailMod.default, {
    product: vehicle,
    user: { role: 'admin', username: 'admin' },
    active: false,
  }));
  assert.ok(detailHtml.includes('L1 City'));
  assert.ok(detailHtml.includes('title="ALSVID L1 城市低跨点碳纤维超长中文全称"'));

  const priceHtml = renderToStaticMarkup(React.createElement(priceMod.default, {
    product: vehicle,
    onClose() {},
  }));
  assert.ok(priceHtml.includes('设置价格 · L1 City'));

  const pubHtml = renderToStaticMarkup(React.createElement(pubMod.default, {
    product: vehicle,
    onClose() {},
  }));
  assert.ok(pubHtml.includes('官网详情内容 · L1 City'));

  const scopedAssetHtml = renderToStaticMarkup(React.createElement(assetMod.default, {
    active: true,
    user: { role: 'admin', username: 'admin' },
    embedded: true,
    fixedProductId: 'v-2',
    fixedProductName: 'L1 City',
    initialView: 'original',
    title: '车型原始素材库',
  }));
  assert.ok(scopedAssetHtml.includes('L1 City'));

  const boardHtml = renderToStaticMarkup(React.createElement(boardMod.default, {
    orders: [{
      id: 'po-1',
      orderNo: 'PO-20261129-001',
      status: '生产中',
      plannedQuantity: 10,
      factory: '常州主厂',
      orderTotal: 10000,
      items: [{ sku: 'L1-EBI-STD-BLK', productName: 'ALSVID L1 城市低跨点碳纤维超长中文全称' }],
    }],
    onOpen() {},
  }));
  assert.ok(boardHtml.includes('L1 × 10') || boardHtml.includes('L1<!-- --> × <!-- -->10') || boardHtml.includes('>L1'), 'ProductionBoard should display concise short name');
});
