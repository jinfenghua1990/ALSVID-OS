'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../db-pool');

test('product-template draft review loads only the requested page, language and revision', async t => {
  const cmsPath = require.resolve('../cms');
  const createPool = db.createPool;
  const calls = [];
  const pageId = '01966a1b-c8d0-7000-8000-000000000099';
  const revision = 7;
  db.createPool = () => ({
    async query(sql, args) {
      calls.push(args);
      assert.match(sql, /draft AS document/);
      assert.match(sql, /id=\$1 AND locale=\$2/);
      assert.match(sql, /page_type='product_template' AND status='active' AND draft IS NOT NULL AND revision=\$4/);
      const [id, locale, , expectedRevision] = args;
      return { rows: id === pageId && locale === 'de' && expectedRevision === revision
        ? [{ id, name: 'Freigegebene Entwurfsvorschau', document: { blocks: [] }, seo: {}, isProductSpecific: false }]
        : [] };
    },
    async end() {},
  });
  delete require.cache[cmsPath];
  t.after(() => { db.createPool = createPool; delete require.cache[cmsPath]; });

  const store = require('../cms').createCmsStore('synthetic-only');
  t.after(() => store.close());
  const options = { draft: true, pageId, expectedRevision: revision };
  const draft = await store.publicProductTemplate('de', '', options);
  assert.equal(draft.id, pageId);
  assert.equal(draft.preview, 'draft');
  assert.equal(draft.locale, 'de');
  assert.deepEqual(draft.blocks, []);
  assert.equal(await store.publicProductTemplate('de', '', { ...options, expectedRevision: revision - 1 }), null);
  assert.equal(await store.publicProductTemplate('zh', '', options), null);
  assert.deepEqual(calls, [[pageId, 'de', '', 7], [pageId, 'de', '', 6], [pageId, 'zh', '', 7]]);
});
