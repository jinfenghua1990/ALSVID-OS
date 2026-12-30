'use strict';
// UNIT_TEST_NO_DATABASE
// 回归：素材详情面板「无法读取该素材详情」——isDesignFrozen 引用了
// site_page_versions.deleted_at，但 101 建表及后续迁移从未建该列，
// detail() 对所有素材报 42703（列表不走该查询，所以列表正常、详情全挂）。
// 修复：冻结判断不依赖 deleted_at，代码修复不依赖补列迁移。
// 补列迁移（deleted_at/label/published_label/draft_label，全部 IF NOT EXISTS）
// 会改变 schema 哈希、触发 CX23 部署门禁，须走维护窗口批准流程单独提交，
// 不随本次代码发布；迁移原文保存在任务目录待批准。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const assetLibrary = fs.readFileSync(path.join(__dirname, '..', 'asset-library.js'), 'utf8');

test('isDesignFrozen 不再引用不存在的 site_page_versions.deleted_at', () => {
  const frozen = assetLibrary.slice(assetLibrary.indexOf('async function isDesignFrozen'));
  const body = frozen.slice(0, frozen.indexOf('async function assertNotFrozen'));
  assert.ok(!/site_page_versions\s+WHERE\s+deleted_at/i.test(body),
    '冻结判断不得依赖迁移中不存在的 deleted_at 列');
  assert.match(body, /SELECT snapshot::text FROM site_page_versions/);
});
