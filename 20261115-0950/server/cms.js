'use strict';

const { createPool } = require('./db-pool');
const { currentActor } = require('./audit-context');
const { isUuidv7, uuidv7 } = require('./uuidv7');

const LANGUAGES = ['zh', 'en', 'de'];
const PAGE_TYPES = ['custom', 'product_template'];
const COMPONENTS = ['hero', 'twoColumn', 'productGallery', 'specs', 'features', 'faq', 'cta'];
const RESERVED_PATHS = ['www', 'catalog', 'api', 'my', 'dealer', 'login'];

function fail(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }
function text(value, max, required = false) {
  if (value == null) { if (required) fail('必填内容不能为空'); return ''; }
  if (typeof value !== 'string' || value.length > max) fail('内容格式或长度无效');
  const result = value.trim();
  if (required && !result) fail('必填内容不能为空');
  return result;
}
function link(value, max = 500) {
  const result = text(value, max);
  if (!result) return '';
  if (result.startsWith('/') && !result.startsWith('//')) return result;
  try {
    const url = new URL(result);
    if (['http:', 'https:'].includes(url.protocol)) return result;
  } catch (_) {}
  fail('链接需使用站内路径或 http(s) 地址');
}
function assetId(value) {
  const result = text(value, 80);
  if (!result) return '';
  if (!isUuidv7(result)) fail('素材编号无效');
  return result;
}
function normalizePath(value) {
  const raw = text(value, 160, true).toLocaleLowerCase().replace(/\/+/g, '/');
  const path = raw.startsWith('/') ? raw : `/${raw}`;
  if (!/^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(path)) fail('页面路径仅支持小写字母、数字和连字符');
  const first = path.slice(1).split('/')[0];
  if (RESERVED_PATHS.includes(first)) fail('该路径与系统路由冲突，请更换');
  return path;
}
function items(value, max, fields) {
  if (!Array.isArray(value) || value.length > max) fail(`列表最多 ${max} 项`);
  return value.map(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) fail('列表项格式无效');
    const result = {};
    for (const [key, size, required] of fields) result[key] = text(row[key], size, required);
    return result;
  });
}
function blockOf(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('组件格式无效');
  const componentKey = input.componentKey;
  if (!COMPONENTS.includes(componentKey)) fail('包含未登记的装修组件，请删除后重试');
  const id = text(input.id, 80) || `b-${uuidv7().slice(-12)}`;
  const props = input.props && typeof input.props === 'object' && !Array.isArray(input.props) ? input.props : {};
  const bindings = input.bindings && typeof input.bindings === 'object' && !Array.isArray(input.bindings) ? input.bindings : {};
  let cleanProps = {}, cleanBindings = {};
  if (componentKey === 'hero') cleanProps = { eyebrow: text(props.eyebrow, 100), title: text(props.title, 180, true), intro: text(props.intro, 1000), ctaLabel: text(props.ctaLabel, 60), ctaHref: link(props.ctaHref) };
  else if (componentKey === 'twoColumn') cleanProps = { title: text(props.title, 180), body: text(props.body, 4000), imageId: assetId(props.imageId), imageSide: props.imageSide === 'left' ? 'left' : 'right' };
  else if (componentKey === 'productGallery') {
    const ids = Array.isArray(bindings.productIds) ? bindings.productIds : [];
    if (ids.length > 8 || ids.some(value => typeof value !== 'string' || !value.trim() || value.length > 80)) fail('商品图库最多关联 8 个产品');
    cleanProps = { heading: text(props.heading, 120) };
    cleanBindings = { productIds: [...new Set(ids.map(value => value.trim()))] };
  } else if (componentKey === 'specs') {
    cleanProps = { heading: text(props.heading, 120) };
    cleanBindings = { productId: text(bindings.productId, 80), fieldSet: 'public_specs' };
  } else if (componentKey === 'features') cleanProps = { heading: text(props.heading, 120), items: items(props.items, 6, [['title', 120, true], ['text', 400]]) };
  else if (componentKey === 'faq') cleanProps = { heading: text(props.heading, 120), items: items(props.items, 12, [['question', 200, true], ['answer', 2000, true]]) };
  else cleanProps = { title: text(props.title, 180, true), text: text(props.text, 600), buttonLabel: text(props.buttonLabel, 60), buttonHref: link(props.buttonHref) };
  return { id, componentKey, schemaVersion: 1, visible: input.visible !== false, props: cleanProps, bindings: cleanBindings };
}
function documentOf(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !Array.isArray(input.blocks)) fail('页面草稿格式无效');
  if (input.blocks.length > 40) fail('单页最多 40 个组件');
  const blocks = input.blocks.map(blockOf);
  if (new Set(blocks.map(block => block.id)).size !== blocks.length) fail('组件编号重复');
  return { blocks };
}
function seoOf(input) {
  if (input == null) return { title: '', description: '' };
  if (typeof input !== 'object' || Array.isArray(input)) fail('SEO 资料格式无效');
  return { title: text(input.title, 180), description: text(input.description, 500) };
}
function createCmsStore(connectionString) {
  const pool = createPool(connectionString, { max: 3, connectionTimeoutMillis: 10000 });
  const columns = `id::text AS id,page_type AS "pageType",locale,path,page_name AS "name",status,draft,published,revision,published_revision AS "publishedRevision",published_version AS "publishedVersion",draft_seo AS "draftSeo",published_seo AS "publishedSeo",updated_by AS "updatedBy",updated_at AS "updatedAt"`;
  async function validateAssets(client, document) {
    const ids = [];
    for (const block of document.blocks) {
      if (block.componentKey === 'twoColumn' && block.props.imageId) ids.push(block.props.imageId);
    }
    if (!ids.length) return;
    const rows = (await client.query("SELECT id::text AS id FROM media_assets WHERE id::text=ANY($1::text[]) AND kind='image'", [ids])).rows;
    if (rows.length !== new Set(ids).size) fail('所选素材不存在或不是图片，请重新选择');
  }
  async function row(id) {
    if (!isUuidv7(id)) fail('页面不存在', 404);
    const data = (await pool.query(`SELECT ${columns} FROM site_pages WHERE id=$1`, [id])).rows[0];
    if (!data) fail('页面不存在', 404);
    return data;
  }
  async function enrich(blocks, locale) {
    const galleryIds = blocks.filter(block => block.componentKey === 'productGallery').flatMap(block => block.bindings.productIds || []);
    const specIds = blocks.filter(block => block.componentKey === 'specs').map(block => block.bindings.productId).filter(Boolean);
    const ids = [...new Set([...galleryIds, ...specIds])];
    if (!ids.length) return blocks;
    const rows = (await pool.query(`SELECT p.id,p.kind,cp.published FROM products p JOIN catalog_publications cp ON cp.product_uuid=p.entity_uuid WHERE p.id=ANY($1::text[]) AND p.status='启用' AND cp.published IS NOT NULL AND cp.published->'languages' ? $2`, [ids, locale])).rows;
    const map = new Map(rows.map(r => {
      const doc = r.published, content = doc.languages[locale];
      return [r.id, {
        product: { id: r.id, kind: r.kind, title: content.title, image: doc.mediaIds[0] ? { url: `/api/catalog/products/${encodeURIComponent(r.id)}/images/${encodeURIComponent(doc.mediaIds[0])}` } : null },
        specifications: content.specifications,
      }];
    }));
    return blocks.map(block => {
      if (block.componentKey === 'productGallery') return { ...block, data: { products: (block.bindings.productIds || []).map(id => map.get(id)?.product).filter(Boolean) } };
      if (block.componentKey === 'specs') return { ...block, data: { specifications: map.get(block.bindings.productId)?.specifications || [] } };
      return block;
    });
  }
  return {
    async list(query = {}) {
      const filters = ["page_type IN ('home','product_template','custom')"], values = [];
      if (query.type) { if (!['home', ...PAGE_TYPES].includes(query.type)) fail('页面类型无效'); values.push(query.type); filters.push(`page_type=$${values.length}`); }
      if (query.locale) { if (!LANGUAGES.includes(query.locale)) fail('语言无效'); values.push(query.locale); filters.push(`locale=$${values.length}`); }
      if (query.q) { values.push(String(query.q).trim().slice(0, 120).toLocaleLowerCase()); filters.push(`(position($${values.length} in lower(page_name))>0 OR position($${values.length} in lower(path))>0)`); }
      return (await pool.query(`SELECT id::text AS id,page_type AS "pageType",locale,path,page_name AS "name",status,revision,published_revision AS "publishedRevision",published_version AS "publishedVersion",draft IS NOT NULL AS "hasDraft",draft_seo AS "draftSeo",published_seo AS "publishedSeo",updated_by AS "updatedBy",updated_at AS "updatedAt" FROM site_pages WHERE ${filters.join(' AND ')} ORDER BY page_type='home' DESC,updated_at DESC LIMIT 200`, values)).rows;
    },
    async get(id) {
      const data = await row(id);
      const versions = (await pool.query('SELECT count(*)::int AS n FROM site_page_versions WHERE page_id=$1', [data.id])).rows[0];
      return { ...data, versionCount: versions.n };
    },
    async create(input = {}) {
      if (!PAGE_TYPES.includes(input.pageType)) fail('页面类型无效');
      const locale = input.locale;
      if (!LANGUAGES.includes(locale)) fail('语言无效');
      const path = normalizePath(input.path), name = text(input.name, 120, true), document = documentOf(input.draft || { blocks: [] }), seo = seoOf(input.seo);
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        await validateAssets(c, document);
        const slugBase = `cms-${locale}-${path.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page'}`.slice(0, 100);
        let slug = slugBase, n = 1;
        while ((await c.query('SELECT 1 FROM site_pages WHERE slug=$1', [slug])).rowCount) slug = `${slugBase}-${++n}`.slice(0, 120);
        const created = (await c.query(`INSERT INTO site_pages(slug,page_type,locale,path,page_name,status,draft,draft_seo,revision,updated_by,updated_at) VALUES($1,$2,$3,$4,$5,'active',$6,$7,1,$8,now()) RETURNING ${columns}`, [slug, input.pageType, locale, path, name, JSON.stringify(document), JSON.stringify(seo), currentActor()])).rows[0];
        await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)', [currentActor(), 'cms.page.create', `site-pages/${created.id}`, null, JSON.stringify({ name, pageType: input.pageType, locale, path })]);
        await c.query('COMMIT');
        return created;
      } catch (error) {
        await c.query('ROLLBACK').catch(() => {});
        if (error.code === '23505') fail('同语言下该页面路径已存在', 409);
        throw error;
      } finally { c.release(); }
    },
    async saveDraft(id, input = {}) {
      if (!Number.isSafeInteger(input.revision) || input.revision < 0) fail('请先加载最新页面');
      const document = documentOf(input.draft), seo = seoOf(input.seo);
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const old = (await c.query(`SELECT ${columns},revision AS rev FROM site_pages WHERE id=$1 FOR UPDATE`, [id])).rows[0];
        if (!old) fail('页面不存在', 404);
        if (old.rev !== input.revision) fail('页面草稿已被其他人更新，请重新加载', 409);
        await validateAssets(c, document);
        const name = input.name === undefined ? old.name : text(input.name, 120, true);
        const path = old.pageType === 'home' ? old.path : normalizePath(input.path === undefined ? old.path : input.path);
        const after = (await c.query(`UPDATE site_pages SET page_name=$1,path=$2,draft=$3,draft_seo=$4,revision=revision+1,updated_by=$5,updated_at=now() WHERE id=$6 RETURNING ${columns}`, [name, path, JSON.stringify(document), JSON.stringify(seo), currentActor(), id])).rows[0];
        await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)', [currentActor(), 'cms.page.save', `site-pages/${id}`, JSON.stringify({ revision: old.rev }), JSON.stringify({ revision: after.revision })]);
        await c.query('COMMIT');
        return after;
      } catch (error) {
        await c.query('ROLLBACK').catch(() => {});
        if (error.code === '23505') fail('同语言下该页面路径已存在', 409);
        throw error;
      } finally { c.release(); }
    },
    async publish(id, input = {}) {
      if (!Number.isSafeInteger(input.revision) || input.revision < 0) fail('请先加载最新页面');
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const old = (await c.query(`SELECT ${columns},revision AS rev FROM site_pages WHERE id=$1 FOR UPDATE`, [id])).rows[0];
        if (!old) fail('页面不存在', 404);
        if (old.rev !== input.revision) fail('页面草稿已被其他人更新，请重新加载', 409);
        if (!old.draft) fail('请先保存页面草稿');
        const document = documentOf(old.draft);
        if (!document.blocks.some(block => block.visible !== false)) fail('页面至少需要一个可见组件才能发布');
        await validateAssets(c, document);
        const next = (await c.query('SELECT COALESCE(max(version),0)+1 AS version FROM site_page_versions WHERE page_id=$1', [id])).rows[0].version;
        await c.query('INSERT INTO site_page_versions(page_id,version,snapshot,seo,created_by) VALUES($1,$2,$3,$4,$5)', [id, next, JSON.stringify(document), JSON.stringify(old.draftSeo || {}), currentActor()]);
        const after = (await c.query(`UPDATE site_pages SET published=$1,published_seo=$2,published_revision=revision+1,published_version=$3,revision=revision+1,updated_by=$4,updated_at=now() WHERE id=$5 RETURNING ${columns}`, [JSON.stringify(document), JSON.stringify(old.draftSeo || {}), next, currentActor(), id])).rows[0];
        await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)', [currentActor(), 'cms.page.publish', `site-pages/${id}`, JSON.stringify({ publishedVersion: old.publishedVersion, revision: old.rev }), JSON.stringify({ publishedVersion: next, revision: after.revision })]);
        await c.query('COMMIT');
        return after;
      } catch (error) { await c.query('ROLLBACK').catch(() => {}); throw error; } finally { c.release(); }
    },
    async versions(id) {
      await row(id);
      return (await pool.query('SELECT version,seo,created_by AS "createdBy",created_at AS "createdAt" FROM site_page_versions WHERE page_id=$1 ORDER BY version DESC', [id])).rows;
    },
    async rollback(id, input = {}) {
      if (!Number.isSafeInteger(input.revision) || input.revision < 0) fail('请先加载最新页面');
      const version = Number(input.version);
      if (!Number.isSafeInteger(version) || version < 1) fail('版本号无效');
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const old = (await c.query(`SELECT ${columns},revision AS rev FROM site_pages WHERE id=$1 FOR UPDATE`, [id])).rows[0];
        if (!old) fail('页面不存在', 404);
        if (old.rev !== input.revision) fail('页面已更新，请重新加载', 409);
        const snapshot = (await c.query('SELECT snapshot,seo FROM site_page_versions WHERE page_id=$1 AND version=$2', [id, version])).rows[0];
        if (!snapshot) fail('历史版本不存在', 404);
        const next = (await c.query('SELECT COALESCE(max(version),0)+1 AS version FROM site_page_versions WHERE page_id=$1', [id])).rows[0].version;
        await c.query('INSERT INTO site_page_versions(page_id,version,snapshot,seo,created_by) VALUES($1,$2,$3,$4,$5)', [id, next, JSON.stringify(snapshot.snapshot), JSON.stringify(snapshot.seo || {}), currentActor()]);
        const after = (await c.query(`UPDATE site_pages SET published=$1,published_seo=$2,published_revision=revision+1,published_version=$3,revision=revision+1,updated_by=$4,updated_at=now() WHERE id=$5 RETURNING ${columns}`, [JSON.stringify(snapshot.snapshot), JSON.stringify(snapshot.seo || {}), next, currentActor(), id])).rows[0];
        await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)', [currentActor(), 'cms.page.rollback', `site-pages/${id}`, JSON.stringify({ publishedVersion: old.publishedVersion }), JSON.stringify({ rolledBackFrom: version, publishedVersion: next })]);
        await c.query('COMMIT');
        return after;
      } catch (error) { await c.query('ROLLBACK').catch(() => {}); throw error; } finally { c.release(); }
    },
    async setStatus(id, status) {
      if (!['active', 'disabled'].includes(status)) fail('页面状态无效');
      const old = await row(id);
      if (old.pageType === 'home' && status === 'disabled') fail('官网首页不能停用');
      return (await pool.query('UPDATE site_pages SET status=$1,updated_by=$2,updated_at=now() WHERE id=$3 RETURNING id::text AS id,status', [status, currentActor(), id])).rows[0];
    },
    async remove(id) {
      const old = await row(id);
      if (old.pageType === 'home') fail('官网首页不能删除');
      if (old.publishedVersion) fail('已发布页面不能直接删除，请先停用', 409);
      await pool.query('DELETE FROM site_pages WHERE id=$1', [id]);
      await pool.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)', [currentActor(), 'cms.page.delete', `site-pages/${id}`, JSON.stringify({ name: old.name, path: old.path }), null]);
      return { ok: true };
    },
    async publicPage(locale, path) {
      if (!LANGUAGES.includes(locale)) fail('语言无效');
      const normalized = normalizePath(path);
      const data = (await pool.query("SELECT id::text AS id,page_name AS \"name\",published,published_seo AS seo FROM site_pages WHERE page_type='custom' AND locale=$1 AND path=$2 AND status='active' AND published IS NOT NULL", [locale, normalized])).rows[0];
      if (!data) return null;
      return { id: data.id, name: data.name, locale, path: normalized, seo: data.seo || {}, blocks: await enrich(data.published.blocks, locale) };
    },
    async publicProductTemplate(locale) {
      if (!LANGUAGES.includes(locale)) fail('语言无效');
      const data = (await pool.query("SELECT id::text AS id,page_name AS \"name\",published,published_seo AS seo FROM site_pages WHERE page_type='product_template' AND locale=$1 AND status='active' AND published IS NOT NULL", [locale])).rows[0];
      if (!data) return null;
      return { id: data.id, name: data.name, locale, seo: data.seo || {}, blocks: data.published.blocks };
    },
    close: () => pool.end(),
  };
}

function registerCmsRoutes(app, cms) {
  function route(method, url, handler, isPublic = false) {
    app.route({ method, url, config: { publicCatalog: isPublic }, bodyLimit: 2 * 1024 * 1024, handler: async (req, reply) => {
      reply.header('Cache-Control', isPublic ? 'public, max-age=60' : 'no-store');
      if (!cms) return reply.code(503).send({ error: '页面服务暂不可用' });
      if (!isPublic && req.user?.role !== 'admin') return reply.code(403).send({ error: '仅管理员可管理页面' });
      try { return await handler(req, reply); }
      catch (error) { return reply.code(error.statusCode || 500).send({ error: error.statusCode ? error.message : '页面操作失败' }); }
    } });
  }
  route('GET', '/api/cms/pages', req => cms.list({ type: req.query.type || '', locale: req.query.locale || '', q: req.query.q || '' }));
  route('POST', '/api/cms/pages', (req, reply) => cms.create(req.body || {}).then(data => reply.code(201).send(data)));
  route('GET', '/api/cms/pages/:id', req => cms.get(req.params.id));
  route('PUT', '/api/cms/pages/:id/draft', req => cms.saveDraft(req.params.id, req.body || {}));
  route('POST', '/api/cms/pages/:id/publish', req => cms.publish(req.params.id, req.body || {}));
  route('GET', '/api/cms/pages/:id/versions', req => cms.versions(req.params.id));
  route('POST', '/api/cms/pages/:id/rollback', req => cms.rollback(req.params.id, req.body || {}));
  route('PATCH', '/api/cms/pages/:id/status', req => cms.setStatus(req.params.id, req.body?.status));
  route('DELETE', '/api/cms/pages/:id', req => cms.remove(req.params.id));
  route('GET', '/api/cms/pages/public', req => cms.publicPage(String(req.query.locale || ''), String(req.query.path || '')), true);
  route('GET', '/api/cms/product-template', req => cms.publicProductTemplate(String(req.query.locale || '')), true);
}

module.exports = { createCmsStore, registerCmsRoutes };
