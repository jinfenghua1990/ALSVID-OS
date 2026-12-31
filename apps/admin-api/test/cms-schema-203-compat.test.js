'use strict';
// UNIT_TEST_NO_DATABASE
// 回归：装修列表/公共/页面管理报「数据库结构未就绪」——迁移 203 四列
// （site_pages.published_label/draft_label、site_page_versions.label/deleted_at）
// 生产未应用，上一版只探测 deleted_at，list/columns/发布插入仍引用 label 三列 42703。
// 缺列时接口必须降级可用：别名 NULL、版本列表无 label 列、别名设置明确 409。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../db-pool');

test('cms list/get/versions work without migration 203 label columns', async t => {
  const cmsPath = require.resolve('../cms');
  const createPool = db.createPool;
  const sqls = [];
  const pageId = '01966a1b-c8d0-7000-8000-0000000000aa';
  const pageRow = { id: pageId, pageType: 'custom', locale: 'de', path: '/x', name: 'X', status: 'active', publishedLabel: null, draftLabel: null };
  const handle = async sql => {
    sqls.push(sql);
    if (sql.includes('information_schema.columns')) return { rows: [] }; // 203 未应用：四列全缺
    if (sql === 'BEGIN' || sql === 'ROLLBACK' || sql === 'COMMIT') return { rows: [] };
    if (sql.includes('FROM site_page_versions') && sql.includes('ORDER BY version DESC')) {
      return { rows: [{ version: 2, seo: {}, label: null, createdBy: 'a', createdAt: '2026-12-31' }] };
    }
    if (sql.includes('count(*)::int AS n FROM site_page_versions')) return { rows: [{ n: 2 }] };
    if (sql.includes('FROM site_pages')) return { rows: [pageRow] };
    assert.fail('Unexpected query: ' + sql);
  };
  db.createPool = () => ({
    query: handle,
    async connect() { return { query: handle, release() {} }; },
    async end() {},
  });
  delete require.cache[cmsPath];
  t.after(() => { db.createPool = createPool; delete require.cache[cmsPath]; });

  const store = require('../cms').createCmsStore('synthetic-only');
  t.after(() => store.close());

  const list = await store.list({});
  assert.equal(list[0].publishedLabel, null);
  const got = await store.get(pageId);
  assert.equal(got.versionCount, 2);
  const versions = await store.versions(pageId);
  assert.equal(versions[0].label, null);

  // 缺列期间不得引用 203 列（探测语句本身除外）
  for (const sql of sqls.filter(s => !s.includes('information_schema'))) {
    assert.ok(!/published_label|draft_label/.test(sql), '不得引用缺失的 label 列: ' + sql);
    assert.ok(!/deleted_at/.test(sql), '不得引用缺失的 deleted_at 列: ' + sql);
    assert.ok(!/(^|[\s,(])label([\s,)]|$)/.test(sql.replace('NULL AS label', '')), '不得引用缺失的 versions.label 列: ' + sql);
  }
  assert.ok(sqls.some(s => s.includes('NULL AS "publishedLabel"')), '列表别名应降级为 NULL');

  // 别名设置明确 409，而不是 500 数据库结构未就绪
  await assert.rejects(store.setLabels(pageId, { publishedLabel: 'v1' }),
    err => err.statusCode === 409 && /迁移 203/.test(err.message));
  await assert.rejects(store.setVersionLabel(pageId, { version: 2, label: 'v2' }),
    err => err.statusCode === 409 && /迁移 203/.test(err.message));
});
