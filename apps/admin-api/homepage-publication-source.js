'use strict';

// CMS is authoritative for a language as soon as an active published home exists.
// Keep the legacy snapshots for migration and history, but reject invisible writes.
const HOME_PUBLICATION_LOCK = "SELECT pg_advisory_xact_lock(hashtext('alsvid_v2:storefront:layout-home'))";
// The original slug=home document stores languages, not CMS blocks.
const CMS_HOME_DOCUMENT_SQL = "jsonb_typeof(published->'blocks')='array'";

async function cmsHomepageOwners(db, scope = 'all') {
  if (!['all', 'zh', 'en', 'de'].includes(scope)) {
    throw Object.assign(new Error('首页发布范围无效'), { statusCode: 400 });
  }
  const { rows } = await db.query(
    `SELECT DISTINCT locale FROM site_pages WHERE path='/' AND page_type IN ('home','custom') AND status='active' AND ${CMS_HOME_DOCUMENT_SQL} AND ($1='all' OR locale=$1 OR locale='*')`,
    [scope]
  );
  return rows.map(row => row.locale);
}

async function assertLegacyHomepageWritable(db, scope = 'all') {
  if ((await cmsHomepageOwners(db, scope)).length) {
    throw Object.assign(new Error('该发布范围已有 CMS 正式首页接管，请从统一装修工作台发布；旧版 HTML 草稿和历史仍保留。'), { statusCode: 409 });
  }
}

module.exports = { HOME_PUBLICATION_LOCK, CMS_HOME_DOCUMENT_SQL, cmsHomepageOwners, assertLegacyHomepageWritable };
