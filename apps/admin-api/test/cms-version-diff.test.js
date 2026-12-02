'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fastify = require('fastify');
const { compareCmsVersions } = require('../cms-version-diff');

test('version diff shows additions, removals, order, and changes to stored content and settings', () => {
  const hero = { id: 'h01', moduleId: 'ALSVID-H01', props: { title: 'Earlier title' }, visible: true };
  const removed = { id: 'h02', props: { description: 'Old only' } };
  const added = { id: 'h04', sharedRef: { mode: 'follow', moduleId: 'shared' }, props: {} };
  const before = { version: 2, snapshot: { blocks: [hero, removed], siteShell: { brand: 'Old brand' } }, seo: { title: 'Old SEO' } };
  const after = { version: 7, snapshot: { blocks: [added, { ...hero, visible: false, props: { title: 'New title' } }], siteShell: { brand: 'New brand' } }, seo: { title: 'New SEO' } };
  assert.deepEqual(compareCmsVersions(before, after), {
    fromVersion: 2,
    toVersion: 7,
    changes: [
      { path: ['siteShell', 'brand'], before: 'Old brand', after: 'New brand' },
      { path: ['seo', 'title'], before: 'Old SEO', after: 'New SEO' },
      { path: ['blockOrder'], before: ['h01', 'h02'], after: ['h04', 'h01'] },
      { path: ['blocks', 'h01', 'props', 'title'], moduleId: 'ALSVID-H01', before: 'Earlier title', after: 'New title' },
      { path: ['blocks', 'h01', 'visible'], moduleId: 'ALSVID-H01', before: true, after: false },
      { path: ['blocks', 'h02'], before: removed, after: undefined },
      { path: ['blocks', 'h04'], before: undefined, after: added },
    ],
  });
});

test('unchanged stored data ignores object key order and compares legacy layouts without blocks', () => {
  const a = { version: 1, snapshot: { languages: { en: {}, de: {} }, blocks: null } };
  const b = { version: 2, snapshot: { languages: { de: {}, en: {} } }, seo: {} };
  assert.deepEqual(compareCmsVersions(a, b).changes, []);
});

test('only admins can read differences and both versions must belong to the requested page', async t => {
  const app = fastify();
  t.after(() => app.close());
  const id = '01954f2a-3a7b-7d91-8c4d-123456789abc';
  const queries = [];
  const poolFile = require.resolve('../db-pool');
  const cmsFile = require.resolve('../cms');
  const oldPool = require.cache[poolFile];
  const oldCms = require.cache[cmsFile];
  const pool = { async query(sql, params) {
    assert.match(sql, /^SELECT version,snapshot,seo FROM site_page_versions WHERE page_id=\$1 AND version IN \(\$2,\$3\) AND deleted_at IS NULL$/);
    queries.push(params);
    const [pageId, ...versions] = params;
    return { rows: pageId === id ? [3, 1].filter(v => versions.includes(v)).map(version => ({ version, snapshot: { blocks: [] }, seo: { title: 'Release ' + version } })) : [] };
  } };
  t.after(() => {
    if (oldPool) require.cache[poolFile] = oldPool; else delete require.cache[poolFile];
    if (oldCms) require.cache[cmsFile] = oldCms; else delete require.cache[cmsFile];
  });
  require.cache[poolFile] = { exports: { createPool: () => pool } };
  delete require.cache[cmsFile];
  const { createCmsStore, registerCmsRoutes } = require('../cms');
  app.addHook('onRequest', async req => { req.user = { role: req.headers['x-fixture-role'] }; });
  registerCmsRoutes(app, createCmsStore('mock'));
  const request = (pageId, query, role = 'admin') => app.inject({ method: 'GET', url: `/api/cms/pages/${pageId}/versions/compare?${query}`, headers: { 'x-fixture-role': role } });

  assert.equal((await request(id, 'from=1&to=3', 'viewer')).statusCode, 403);
  for (const query of ['from=1&to=1', 'from=1&to=3.5', 'from=1', 'from=1&to=2147483648']) {
    assert.equal((await request(id, query)).statusCode, 400);
  }
  assert.equal((await request('invalid-id', 'from=1&to=3')).statusCode, 404);
  assert.deepEqual(queries, []);
  const result = await request(id, 'from=1&to=3');
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.deepEqual(result.json(), { fromVersion: 1, toVersion: 3, changes: [{ path: ['seo', 'title'], before: 'Release 1', after: 'Release 3' }] });
  assert.equal((await request(id, 'from=1&to=2')).statusCode, 404);
  assert.equal((await request('01954f2a-3a7b-7d91-8c4d-aaaaaaaaaaaa', 'from=1&to=3')).statusCode, 404);
});
