import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('CMS product links preserve the public page language', async t => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  t.after(() => vite.close());
  const { BlocksRenderer } = await vite.ssrLoadModule('/src/pages/cms-blocks.jsx');
  const blocks = [{ id: 'gallery', componentKey: 'productGallery', data: { products: [{ id: 'bike 1', title: 'Bike', kind: 'vehicle' }] } }];
  for (const lang of ['zh', 'en', 'de']) {
    const html = renderToStaticMarkup(React.createElement(BlocksRenderer, { blocks, lang }));
    assert.match(html, new RegExp(`href="/www/${lang}/products/bike%201"`));
  }
});

test('商品详情和列表装修使用真实发布版本并在保存或审核时锁定编辑操作', () => {
  const source = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/pages/ProductDesignPanels.jsx'), 'utf8');
  assert.match(source, /publishedVersion=\{listing\.publishedRevision \|\| null\}/);
  assert.match(source, /<fieldset disabled=\{busy \|\| reviewOpen\}/);
  const catalogPanel = source.slice(source.indexOf('export function CatalogLayoutPanel'), source.indexOf('\nfunction SceneFields'));
  assert.match(catalogPanel, /<fieldset disabled=\{busy \|\| reviewOpen\}/);
  assert.match(catalogPanel, /reviewOpen=\{reviewOpen\}/);
  assert.match(source, /disabled=\{!dirty \|\| busy \|\| reviewOpen\}/);
  assert.doesNotMatch(source, /publishedVersion=\{listing\.published \? 1 : null\}/);
});
