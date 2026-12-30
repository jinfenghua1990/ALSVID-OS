'use strict';
// UNIT_TEST_NO_DATABASE
// 回归：素材详情面板「无法读取该素材详情」——isDesignFrozen 引用了
// site_page_versions.deleted_at，但 101 建表及后续迁移从未建该列，
// detail() 对所有素材报 42703（列表不走该查询，所以列表正常、详情全挂）。
// 修复：冻结判断不依赖 deleted_at；补列迁移 203 全部 IF NOT EXISTS。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const assetLibrary = fs.readFileSync(path.join(__dirname, '..', 'asset-library.js'), 'utf8');
const migration = fs.readFileSync(
  path.join(__dirname, '..', 'migrations', '203_site_page_version_soft_delete.sql'), 'utf8');

test('isDesignFrozen 不再引用不存在的 site_page_versions.deleted_at', () => {
  const frozen = assetLibrary.slice(assetLibrary.indexOf('async function isDesignFrozen'));
  const body = frozen.slice(0, frozen.indexOf('async function assertNotFrozen'));
  assert.ok(!/site_page_versions\s+WHERE\s+deleted_at/i.test(body),
    '冻结判断不得依赖迁移中不存在的 deleted_at 列');
  assert.match(body, /SELECT snapshot::text FROM site_page_versions/);
});

test('迁移 203 补齐 cms.js 期望的四列且全部幂等', () => {
  for (const column of ['deleted_at', 'label', 'published_label', 'draft_label']) {
    assert.match(migration, new RegExp(`ADD COLUMN IF NOT EXISTS ${column}\\b`),
      `迁移 203 应以 IF NOT EXISTS 补 ${column}`);
  }
});
