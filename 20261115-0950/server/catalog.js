const { createPool } = require('./db-pool');
const { currentActor } = require('./audit-context');
const { isUuidv7 } = require('./uuidv7');

const LANGUAGES = ['zh', 'en', 'de'];
const SITE_ORIGIN = 'https://www.alsvidbike.com';
function fail(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }
function text(value, max, required = false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail('发布内容格式或长度无效');
  return value.trim();
}
function documentOf(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('发布内容格式无效');
  const languages = {};
  for (const lang of LANGUAGES) {
    const value = input.languages?.[lang];
    if (value == null) continue;
    if (!Array.isArray(value.specifications) || value.specifications.length > 30) fail('参数最多 30 项');
    languages[lang] = {
      title: text(value.title, 160, true), description: text(value.description, 10000),
      specifications: value.specifications.map(row => ({ label: text(row?.label, 80, true), value: text(row?.value, 500, true) })),
    };
  }
  if (!Object.keys(languages).length) fail('请至少填写一种语言的产品名称');
  if (!Array.isArray(input.mediaIds) || input.mediaIds.length > 12 || input.mediaIds.some(id => typeof id !== 'string' || !id || id.length > 160)) fail('最多选择 12 张产品图片');
  if (new Set(input.mediaIds).size !== input.mediaIds.length) fail('不能重复选择图片');
  const result = { model: text(input.model, 100), languages, mediaIds: input.mediaIds };
  if (input.seo != null) {
    if (typeof input.seo !== 'object' || Array.isArray(input.seo)) fail('SEO 资料格式无效');
    const seo = input.seo;
    const slug = text(seo.slug ?? '', 80);
    const canonical = text(seo.canonical ?? '', 500);
    if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) fail('URL 别名须使用小写字母、数字和连字符');
    if (canonical) {
      let url; try { url = new URL(canonical); } catch { fail('Canonical URL 格式无效'); }
      if (!['http:', 'https:'].includes(url.protocol)) fail('Canonical URL 格式无效');
    }
    result.seo = { slug, title: text(seo.title ?? '', 180), description: text(seo.description ?? '', 500), keywords: text(seo.keywords ?? '', 500), canonical };
  }
  return result;
}
function homepageDocumentOf(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !input.languages || typeof input.languages !== 'object') fail('首页内容格式无效');
  const languages = {};
  for (const lang of LANGUAGES) {
    const value = input.languages[lang];
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail('请补齐中文、英文和德文首页内容');
    const featuredProductIds = value.featuredProductIds;
    if (!Array.isArray(featuredProductIds) || featuredProductIds.length > 6 || featuredProductIds.some(id => typeof id!=='string'||!id.trim()||id.length>160) || new Set(featuredProductIds).size !== featuredProductIds.length) fail('首页精选产品无效，最多选择 6 项');
    languages[lang] = {
      eyebrow: text(value.eyebrow, 100, true),
      title: text(value.title, 180, true),
      intro: text(value.intro, 1000, true),
      browse: text(value.browse, 80, true),
      featuredProductIds,
    };
  }
  return { languages };
}
function createCatalogStore(connectionString) {
  const pool = createPool(connectionString, { max: 3, connectionTimeoutMillis: 10000 });
  const columns = 'product_id AS "productId",draft,published,revision,published_revision AS "publishedRevision",legacy_product_market AS "legacyMarket"';
  const empty = id => ({ productId: id, draft: null, published: null, revision: 0, publishedRevision: null, legacyMarket: null });
  async function product(client, id, lock = false) {
    const row = (await client.query('SELECT id,kind,status FROM products WHERE id=$1' + (lock ? ' FOR UPDATE' : ''), [id])).rows[0];
    if (!row) fail('产品不存在', 404);
    return row;
  }
  async function validateMedia(client, id, document) {
    if (!document.mediaIds.length) return;
    const legacy = (await client.query("SELECT id FROM product_media WHERE product_id=$1 AND id=ANY($2::text[]) AND content_type IN ('image/jpeg','image/png','image/webp','image/avif')", [id, document.mediaIds])).rows;
    const legacyIds = new Set(legacy.map(row => row.id));
    const assetIds = document.mediaIds.filter(mediaId => !legacyIds.has(mediaId));
    const assets = assetIds.length ? (await client.query("SELECT id::text AS id FROM media_assets WHERE id::text=ANY($1::text[]) AND kind='image' AND content_type IN ('image/jpeg','image/png','image/webp','image/avif')", [assetIds])).rows : [];
    if (legacy.length + assets.length !== document.mediaIds.length) fail('所选图片不存在，请从素材空间重新选择');
  }
  async function change(id, input, action) {
    if (!Number.isSafeInteger(input.revision) || input.revision < 0) fail('请先加载最新发布内容');
    const draft = action === 'save' ? documentOf(input.document) : null;
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const p = await product(c, id, true);
      const old = (await c.query(`SELECT ${columns} FROM catalog_publications WHERE product_id=$1 FOR UPDATE`, [id])).rows[0] || empty(id);
      if (old.revision !== input.revision) fail('发布内容已被更新，请重新加载', 409);
      if (action === 'save') {
        await validateMedia(c, id, draft);
        await c.query('INSERT INTO catalog_publications(product_id,draft,revision) VALUES($1,$2,1) ON CONFLICT(product_id) DO UPDATE SET draft=$2,revision=catalog_publications.revision+1', [id, JSON.stringify(draft)]);
      } else if (action === 'publish') {
        if (p.status !== '启用') fail('请先启用产品');
        if (!old.draft) fail('请先保存发布草稿');
        await validateMedia(c, id, documentOf(old.draft));
        await c.query('UPDATE catalog_publications SET published=draft,revision=revision+1,published_revision=revision+1 WHERE product_id=$1', [id]);
      } else {
        if (!old.published) fail('产品尚未发布');
        await c.query('UPDATE catalog_publications SET published=NULL,published_revision=NULL,revision=revision+1 WHERE product_id=$1', [id]);
      }
      const row = (await c.query(`SELECT ${columns} FROM catalog_publications WHERE product_id=$1`, [id])).rows[0];
      await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)', [currentActor(), `catalog.${action}`, `products/${id}/publication`, JSON.stringify(old), JSON.stringify(row)]);
      await c.query('COMMIT');
      // 商品发布内容变更会影响官网首页装修快照的商品卡片：清空短缓存，访客下次请求即时反映。
      if (action === 'publish' || action === 'unpublish') clearProductCardCache();
      return row;
    } catch (error) { await c.query('ROLLBACK').catch(() => {}); throw error; }
    finally { c.release(); }
  }
  const visible = "FROM catalog_publications cp JOIN products p ON p.id=cp.product_id WHERE p.status='启用' AND cp.published IS NOT NULL";
  function publicRow(row, lang) {
    // Never spread a product or stored JSON document into a public response.
    const doc = documentOf(row.published), locale = doc.languages[lang];
    if (!locale) return null;
    return { id: row.id, kind: row.kind, model: doc.model, title: locale.title, description: locale.description, specifications: locale.specifications, languages: Object.keys(doc.languages), images: doc.mediaIds.map(id => ({ id, url: `/api/catalog/products/${encodeURIComponent(row.id)}/images/${encodeURIComponent(id)}` })), prices: row.prices || [] };
  }
  async function homepageProducts(client, ids, lang) {
    if (!ids.length) return [];
    const rows=(await client.query(`SELECT p.id,p.kind,cp.published FROM products p JOIN catalog_publications cp ON cp.product_uuid=p.entity_uuid WHERE p.id=ANY($1::text[]) AND p.status='启用' AND cp.published IS NOT NULL AND cp.published->'languages' ? $2 ORDER BY array_position($1::text[],p.id)`,[ids,lang])).rows;
    return rows.map(row=>publicRow(row,lang));
  }
  async function changeHomepage(input, action) {
    if (!Number.isSafeInteger(input.revision) || input.revision < 0) fail('请先加载最新首页内容');
    const draft=action==='save'?homepageDocumentOf(input.document):null, c=await pool.connect();
    try {
      await c.query('BEGIN');
      const old=(await c.query('SELECT id,draft,published,revision,published_revision AS "publishedRevision" FROM site_pages WHERE slug=$1 FOR UPDATE',['home'])).rows[0];
      if(!old)fail('首页内容记录不存在',404);
      if(old.revision!==input.revision)fail('首页内容已更新，请重新加载',409);
      const candidate=action==='save'?draft:old.draft;
      if(action==='save'||action==='publish'){
        if(!candidate)fail('请先保存首页草稿');
        for(const lang of LANGUAGES){const rows=await homepageProducts(c,candidate.languages[lang].featuredProductIds,lang);if(rows.length!==candidate.languages[lang].featuredProductIds.length)fail('精选产品必须已在对应语言发布')}
      }else if(!old.published)fail('首页尚未发布');
      let after;
      if(action==='save') after=(await c.query('UPDATE site_pages SET draft=$1,revision=revision+1,updated_by=$2,updated_at=now() WHERE id=$3 RETURNING id,draft,published,revision,published_revision AS "publishedRevision",updated_by AS "updatedBy",updated_at AS "updatedAt"',[JSON.stringify(draft),currentActor(),old.id])).rows[0];
      else if(action==='publish') after=(await c.query('UPDATE site_pages SET published=draft,revision=revision+1,published_revision=revision+1,updated_by=$1,updated_at=now() WHERE id=$2 RETURNING id,draft,published,revision,published_revision AS "publishedRevision",updated_by AS "updatedBy",updated_at AS "updatedAt"',[currentActor(),old.id])).rows[0];
      else after=(await c.query('UPDATE site_pages SET published=NULL,published_revision=NULL,revision=revision+1,updated_by=$1,updated_at=now() WHERE id=$2 RETURNING id,draft,published,revision,published_revision AS "publishedRevision",updated_by AS "updatedBy",updated_at AS "updatedAt"',[currentActor(),old.id])).rows[0];
      await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)',[currentActor(),`site.home.${action}`,'site-pages/home',JSON.stringify(old),JSON.stringify(after)]);
      await c.query('COMMIT');
      return after;
    }catch(error){await c.query('ROLLBACK').catch(()=>{});throw error}finally{c.release()}
  }
  const LAYOUT_COLUMNS='project,html,css,translations,version,published_version AS "publishedVersion",published_at AS "publishedAt",published_by AS "publishedBy",updated_by AS "updatedBy",updated_at AS "updatedAt"';
  // 多语言：中文稿是唯一编辑源，英/德只存“中文原文 → 译文”的文本层
  const LAYOUT_LOCALES=['en','de'];
  function cleanTranslations(value){
    if(value===undefined||value===null)return undefined;
    if(typeof value!=='object'||Array.isArray(value))fail('翻译内容格式无效');
    const out={};
    for(const locale of LAYOUT_LOCALES){
      const table=value[locale];
      if(table===undefined||table===null){out[locale]={};continue}
      if(typeof table!=='object'||Array.isArray(table))fail('翻译内容格式无效');
      const pairs={};
      for(const [key,text] of Object.entries(table)){
        if(typeof key!=='string'||!key.trim())continue;
        if(typeof text!=='string')continue;
        if(!text.trim())continue;
        if(key.length>2000||text.length>4000)fail('单条文案过长');
        pairs[key.slice(0,2000)]=text.slice(0,4000);
        if(Object.keys(pairs).length>=2000)fail('翻译条目过多');
      }
      out[locale]=pairs;
    }
    return out;
  }
  // 发布快照里的语言版本：html/css 已按该语言渲染好，这里只做体积与结构校验
  function cleanLocaleSnapshots(value){
    if(value===undefined||value===null)return {};
    if(typeof value!=='object'||Array.isArray(value))fail('多语言页面格式无效');
    const out={};
    for(const locale of LAYOUT_LOCALES){
      const snapshot=value[locale];
      if(!snapshot)continue;
      const html=cleanPageHtml(layoutText(snapshot.html,`${locale} 页面 HTML`,2*1024*1024));
      const css=layoutText(snapshot.css,`${locale} 页面样式`,2*1024*1024);
      if(!html||!String(html).trim())continue;
      out[locale]={html,css:css||''};
    }
    return out;
  }
  // grapesjs 导出的 HTML 会自带 <body> 包裹，发布前去掉，避免页面里再套一层 body
  function cleanPageHtml(html){
    if(typeof html!=='string')return html;
    return html.trim().replace(/^<body[^>]*>/i,'').replace(/<\/body>\s*$/i,'').trim();
  }
  function layoutText(value,label,limit){
    if(value===undefined||value===null)return null;
    if(typeof value!=='string')fail(`${label}格式无效`);
    if(Buffer.byteLength(value,'utf8')>limit)fail(`${label}超过长度限制`);
    return value;
  }
  async function storefrontLayoutDraft() {
    return (await pool.query(`SELECT ${LAYOUT_COLUMNS} FROM storefront_layout_drafts WHERE slug=$1`,['home'])).rows[0]||null;
  }
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  // 官网首页装修快照里的商品卡片只有 data-alsvid-product-id 和占位文案。
  // 输出给访客前按已发布的商品资料注入标题/主图：后台改商品即生效，不必重新装修发布。
  // 短时效内存缓存：同一批商品（4 个车型）跨请求不变，缓存 60s 即可消除绝大多数重复查询；
  // 商品发布/下线时主动清空，保证后台改动最多 60s 内（或即时）反映到官网首页。
  const PRODUCT_CARD_CACHE_TTL = 60 * 1000;
  const productCardCache = new Map();
  function productCardCacheKey(ids, locale) { return `${locale}|${[...ids].sort().join(',')}`; }
  function getCachedProductCards(ids, locale) {
    const hit = productCardCache.get(productCardCacheKey(ids, locale));
    if (hit && Date.now() - hit.at < PRODUCT_CARD_CACHE_TTL) return hit.products;
    if (hit) productCardCache.delete(productCardCacheKey(ids, locale));
    return null;
  }
  function setCachedProductCards(ids, locale, products) {
    productCardCache.set(productCardCacheKey(ids, locale), { at: Date.now(), products });
  }
  function clearProductCardCache() { productCardCache.clear(); }
  async function decorateProductCards(html, locale) {
    if (typeof html !== 'string' || !html.includes('data-alsvid-product-id=')) return html;
    try {
      const ids = [...new Set([...html.matchAll(/data-alsvid-product-id="([^"]+)"/g)].map(match => match[1]))];
      if (!ids.length) return html;
      let products = getCachedProductCards(ids, locale);
      if (!products) {
        const rows = (await pool.query(`SELECT p.id,p.kind,cp.published,'[]'::jsonb AS prices
          FROM catalog_publications cp JOIN products p ON p.id=cp.product_id
          WHERE p.id=ANY($1::text[]) AND p.status='启用' AND cp.published IS NOT NULL AND cp.published->'languages' ? $2`, [ids, locale])).rows;
        products = new Map(rows.map(row => [row.id, publicRow(row, locale)]).filter(([, item]) => item));
        setCachedProductCards(ids, locale, products);
      }
      if (!products.size) return html;
      return html.replace(/<article\b([^>]*\bdata-alsvid-product-id="([^"]+)"[^>]*)>([\s\S]*?)<\/article>/g, (full, attrs, id, inner) => {
        const item = products.get(id);
        if (!item) return full;
        let body = inner;
        const image = item.images?.[0]?.url;
        if (image) body = body.replace(/<div\s+class="product-image"[^>]*>[\s\S]*?<\/div>/i,
          `<div class="product-image"><img src="${escapeHtml(image)}" alt="${escapeHtml(item.title)}" loading="lazy" style="width:100%;height:100%;object-fit:contain;display:block" /></div>`);
        if (item.title) body = body.replace(/<h3\b[^>]*>[\s\S]*?<\/h3>/i, `<h3>${escapeHtml(item.title)}</h3>`);
        return `<article${attrs}>${body}</article>`;
      });
    } catch (error) {
      console.error(JSON.stringify({ level: 'error', code: 'LAYOUT_PRODUCT_DECORATE_FAILED', message: String(error?.message || '').slice(0, 200) }));
      return html;
    }
  }
  async function publishedStorefrontLayout(locale) {
    const row=(await pool.query('SELECT published,published_version AS "publishedVersion",published_at AS "publishedAt" FROM storefront_layout_drafts WHERE slug=$1',['home'])).rows[0];
    if(!row?.published)return null;
    const base={html:row.published.html||'',css:row.published.css||'',version:row.publishedVersion||null,publishedAt:row.publishedAt||null};
    const locales=row.published.locales&&typeof row.published.locales==='object'?row.published.locales:{};
    const available=Object.keys(locales).filter(code=>locales[code]?.html);
    if(locale&&locale!=='zh'){
      const snapshot=locales[locale];
      // 该语言没发布就返回 null，让前台回退到系统默认模板（而不是显示中文版式）
      if(!snapshot?.html)return null;
      return {html:await decorateProductCards(snapshot.html,locale),css:snapshot.css||'',version:base.version,publishedAt:base.publishedAt,locale,available};
    }
    return {...base,html:await decorateProductCards(base.html,'zh'),locale:'zh',available};
  }
  // 发布：把当前草稿的 HTML/CSS 固化为访客可见快照；草稿继续可改，互不影响。
  async function publishStorefrontLayoutDraft(input={}) {
    if(!Number.isSafeInteger(input.expectedVersion)||input.expectedVersion<0)fail('请先读取最新云端草稿');
    const c=await pool.connect();
    try{
      await c.query('BEGIN');
      await c.query("SELECT pg_advisory_xact_lock(hashtext('alsvid_v2:storefront:layout-home'))");
      const old=(await c.query('SELECT id,version,html,css,published_version AS "publishedVersion" FROM storefront_layout_drafts WHERE slug=$1 FOR UPDATE',['home'])).rows[0];
      if(!old)fail('云端还没有装修草稿，请先保存草稿再发布');
      if(old.version!==input.expectedVersion)fail('云端装修草稿已更新，请重新读取后再发布',409);
      const html=cleanPageHtml(layoutText(input.html,'页面 HTML',2*1024*1024)||old.html);
      const css=layoutText(input.css,'页面样式',2*1024*1024)||old.css;
      if(!html||!String(html).trim())fail('当前草稿没有可发布的页面内容');
      const locales=cleanLocaleSnapshots(input.locales);
      const snapshot=JSON.stringify({html,css:css||'',version:old.version,locales});
      const after=(await c.query('UPDATE storefront_layout_drafts SET html=$1,css=$2,published=$3::jsonb,published_version=version,published_by=$4,published_at=now() WHERE id=$5 RETURNING published_version AS "publishedVersion",published_at AS "publishedAt"',[html,css||'',snapshot,currentActor(),old.id])).rows[0];
      await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)',[currentActor(),'storefront.layout.publish','storefront-layout-drafts/home',JSON.stringify({publishedVersion:old.publishedVersion||null}),JSON.stringify({publishedVersion:after.publishedVersion,bytes:Buffer.byteLength(html,'utf8'),locales:Object.keys(locales)})]);
      await c.query('COMMIT');
      return after;
    }catch(error){await c.query('ROLLBACK').catch(()=>{});throw error}finally{c.release()}
  }
  async function unpublishStorefrontLayout() {
    const c=await pool.connect();
    try{
      await c.query('BEGIN');
      await c.query("SELECT pg_advisory_xact_lock(hashtext('alsvid_v2:storefront:layout-home'))");
      const old=(await c.query('SELECT id,published_version AS "publishedVersion" FROM storefront_layout_drafts WHERE slug=$1 FOR UPDATE',['home'])).rows[0];
      if(!old||!old.publishedVersion)return {publishedVersion:null};
      await c.query('UPDATE storefront_layout_drafts SET published=NULL,published_version=NULL,published_by=NULL,published_at=NULL WHERE id=$1',[old.id]);
      await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)',[currentActor(),'storefront.layout.unpublish','storefront-layout-drafts/home',JSON.stringify({publishedVersion:old.publishedVersion}),JSON.stringify({publishedVersion:null})]);
      await c.query('COMMIT');
      return {publishedVersion:null};
    }catch(error){await c.query('ROLLBACK').catch(()=>{});throw error}finally{c.release()}
  }
  async function saveStorefrontLayoutDraft(input) {
    if(!input||!input.project||typeof input.project!=='object'||Array.isArray(input.project))fail('装修方案格式无效');
    if(!Number.isSafeInteger(input.expectedVersion)||input.expectedVersion<0)fail('请先读取最新云端草稿');
    const html=cleanPageHtml(layoutText(input.html,'页面 HTML',2*1024*1024)),css=layoutText(input.css,'页面样式',2*1024*1024);
    const translations=cleanTranslations(input.translations);
    const translationsJson=translations?JSON.stringify(translations):null;
    let serialized;
    try{serialized=JSON.stringify(input.project)}catch(_){fail('装修方案格式无效')}
    if(typeof serialized!=='string'||Buffer.byteLength(serialized,'utf8')>4*1024*1024)fail('装修方案不能超过 4 MB');
    const c=await pool.connect();
    try{
      await c.query('BEGIN');
      await c.query("SELECT pg_advisory_xact_lock(hashtext('alsvid_v2:storefront:layout-home'))");
      const old=(await c.query('SELECT id,project,version,updated_by AS "updatedBy",updated_at AS "updatedAt" FROM storefront_layout_drafts WHERE slug=$1 FOR UPDATE',['home'])).rows[0]||null;
      const version=old?.version||0;
      if(version!==input.expectedVersion)fail('云端装修草稿已更新，请重新读取',409);
      const after=old
        ?(await c.query(`UPDATE storefront_layout_drafts SET project=$1,html=COALESCE($4,html),css=COALESCE($5,css),translations=COALESCE($6::jsonb,translations),version=version+1,updated_by=$2,updated_at=now() WHERE id=$3 RETURNING ${LAYOUT_COLUMNS}`,[serialized,currentActor(),old.id,html,css,translationsJson])).rows[0]
        :(await c.query(`INSERT INTO storefront_layout_drafts(slug,project,html,css,translations,version,updated_by) VALUES($1,$2,$4,$5,COALESCE($6::jsonb,'{}'::jsonb),1,$3) RETURNING ${LAYOUT_COLUMNS}`,['home',serialized,currentActor(),html,css,translationsJson])).rows[0];
      await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)',[currentActor(),'storefront.layout_draft.save','storefront-layout-drafts/home',old?JSON.stringify({version:old.version,updatedAt:old.updatedAt}):null,JSON.stringify({version:after.version,updatedAt:after.updatedAt})]);
      await c.query('COMMIT');
      return after;
    }catch(error){await c.query('ROLLBACK').catch(()=>{});throw error}finally{c.release()}
  }
  return {
    async getDraft(id) { await product(pool, id); return (await pool.query(`SELECT ${columns} FROM catalog_publications WHERE product_id=$1`, [id])).rows[0] || empty(id); },
    save: (id, input) => change(id, input, 'save'),
    publish: (id, input) => change(id, input, 'publish'),
    unpublish: (id, input) => change(id, input, 'unpublish'),
    async homepageAdmin() {return (await pool.query('SELECT id,draft,published,revision,published_revision AS "publishedRevision",updated_by AS "updatedBy",updated_at AS "updatedAt" FROM site_pages WHERE slug=$1',['home'])).rows[0]||null;},
    saveHomepage: input=>changeHomepage(input,'save'),
    publishHomepage: input=>changeHomepage(input,'publish'),
    unpublishHomepage: input=>changeHomepage(input,'unpublish'),
    storefrontLayoutDraft,
    publishedStorefrontLayout,
    publishStorefrontLayoutDraft,
    unpublishStorefrontLayout,
    saveStorefrontLayoutDraft,
    async homepage(lang) {const row=(await pool.query('SELECT published FROM site_pages WHERE slug=$1',['home'])).rows[0];if(!row?.published)return null;const content=row.published.languages?.[lang];if(!content)return null;return {...content,products:await homepageProducts(pool,content.featuredProductIds,lang)};},
    async list(lang, page, kind = null, search = '') {
      const filters=[],values=[lang,(page-1)*24];
      if(kind){values.push(kind);filters.push(`p.kind=$${values.length}`)}
      if(search){values.push(search.toLocaleLowerCase());const term=`$${values.length}`;filters.push(`(position(${term} in lower(coalesce(cp.published->'languages'->$1->>'title','')))>0 OR position(${term} in lower(coalesce(cp.published->'languages'->$1->>'description','')))>0 OR position(${term} in lower(coalesce(cp.published->>'model','')))>0 OR position(${term} in lower(coalesce(p.name,'')))>0 OR position(${term} in lower(coalesce(p.model,'')))>0 OR EXISTS (SELECT 1 FROM storefront_offers o JOIN skus s ON s.entity_uuid=o.sku_uuid WHERE s.product_uuid=p.entity_uuid AND o.published AND (position(${term} in lower(s.code))>0 OR position(${term} in lower(coalesce(s.spec,'')))>0 OR position(${term} in lower(coalesce(s.color_code,'')))>0)))`)}
      const filter=filters.length?` AND ${filters.join(' AND ')}`:'';
      const rows = (await pool.query(`SELECT p.id,p.kind,cp.published,COALESCE(price.rows,'[]'::jsonb) AS prices FROM catalog_publications cp JOIN products p ON p.id=cp.product_id LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('currency',offers.currency,'unitPrice',offers.unit_price) ORDER BY offers.currency) AS rows FROM (SELECT o.currency,min(o.unit_price)::text AS unit_price FROM storefront_offers o JOIN skus s ON s.entity_uuid=o.sku_uuid WHERE s.product_uuid=p.entity_uuid AND o.published GROUP BY o.currency) offers) price ON true WHERE p.status='启用' AND cp.published IS NOT NULL AND cp.published->'languages' ? $1${filter} ORDER BY p.id LIMIT 25 OFFSET $2`, values)).rows;
      return { items: rows.slice(0, 24).map(row => publicRow(row, lang)), hasMore: rows.length > 24 };
    },
    async get(id, lang) { const row = (await pool.query(`SELECT p.id,p.kind,cp.published ${visible} AND p.id=$1`, [id])).rows[0]; return row ? publicRow(row, lang) : null; },
    async offers(id,lang) {return (await pool.query(`SELECT s.code AS sku,s.spec,s.color_code AS color,o.currency,o.unit_price::text AS "unitPrice" FROM storefront_offers o JOIN skus s ON s.entity_uuid=o.sku_uuid JOIN products p ON p.entity_uuid=s.product_uuid JOIN catalog_publications cp ON cp.product_uuid=p.entity_uuid WHERE p.id=$1 AND p.status='启用' AND cp.published IS NOT NULL AND cp.published->'languages' ? $2 AND o.published ORDER BY s.code,o.currency`,[id,lang])).rows;},
    async sitemapProducts() {return (await pool.query(`SELECT p.id,array_agg(DISTINCT languages.code ORDER BY languages.code) AS languages FROM products p JOIN catalog_publications cp ON cp.product_uuid=p.entity_uuid CROSS JOIN LATERAL jsonb_object_keys(cp.published->'languages') AS languages(code) WHERE p.status='启用' AND cp.published IS NOT NULL AND languages.code=ANY($1::text[]) GROUP BY p.id ORDER BY p.id`,[LANGUAGES])).rows;},
    async adminOffers() {return (await pool.query('SELECT o.id,p.id AS "productId",p.name AS "productName",s.code AS sku,o.currency,o.unit_price::text AS "unitPrice",o.published,o.revision FROM storefront_offers o JOIN skus s ON s.entity_uuid=o.sku_uuid JOIN products p ON p.entity_uuid=s.product_uuid ORDER BY p.name,s.code,o.currency')).rows;},
    async saveOffer(input,id=null) {
      const sku=String(input.sku||'').trim(),currency=input.currency,price=typeof input.unitPrice==='number'||typeof input.unitPrice==='string'?String(input.unitPrice).trim():'',published=input.published;
      if(!sku||sku.length>80||!['EUR','CNY'].includes(currency)||!/^\d+(?:\.\d{1,2})?$/.test(price)||Number(price)>100000000||typeof published!=='boolean'||(id&&(!isUuidv7(id)||!Number.isInteger(input.revision))))fail('公开价格资料无效');
      const c=await pool.connect();try {await c.query('BEGIN');const product=(await c.query('SELECT s.entity_uuid,p.status FROM skus s JOIN products p ON p.entity_uuid=s.product_uuid WHERE s.code=$1 FOR SHARE OF s,p',[sku])).rows[0];if(!product)fail('SKU 不存在',404);if(!id&&product.status!=='启用')fail('停用产品不能新增商城报价');let old=null,row;
        if(id){old=(await c.query('SELECT id,sku_uuid AS "skuUuid",currency,unit_price::text AS "unitPrice",published,revision FROM storefront_offers WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!old)fail('公开价格不存在',404);if(old.revision!==input.revision)fail('公开价格已更新，请重新载入',409);if(old.skuUuid!==product.entity_uuid||old.currency!==currency)fail('不能修改价格所属 SKU 或币种');
          row=(await c.query('UPDATE storefront_offers SET unit_price=$1,published=$2,revision=revision+1,updated_at=now() WHERE id=$3 RETURNING id,unit_price::text AS "unitPrice",published,revision',[price,published,id])).rows[0];
        }else row=(await c.query('INSERT INTO storefront_offers(sku_uuid,currency,unit_price,published) VALUES($1,$2,$3,$4) RETURNING id,unit_price::text AS "unitPrice",published,revision',[product.entity_uuid,currency,price,published])).rows[0];
        const after={...row,sku,currency};await c.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)',[currentActor(),id?'storefront.offer.update':'storefront.offer.create',`storefront-offers/${row.id}`,old?JSON.stringify(old):null,JSON.stringify(after)]);await c.query('COMMIT');return after;
      }catch(e){await c.query('ROLLBACK').catch(()=>{});if(e.code==='23505')fail('该 SKU 和币种的价格已存在',409);throw e}finally{c.release()}
    },
    async image(id, mediaId) {
      const legacy = (await pool.query(`SELECT pm.object_key AS key,pm.content_type AS "contentType" FROM product_media pm JOIN catalog_publications cp ON cp.product_id=pm.product_id JOIN products p ON p.id=cp.product_id WHERE p.id=$1 AND pm.id=$2 AND p.status='启用' AND cp.published->'mediaIds' ? pm.id AND pm.content_type IN ('image/jpeg','image/png','image/webp','image/avif')`, [id, mediaId])).rows[0];
      if (legacy) return legacy;
      return (await pool.query(`SELECT ma.object_key AS key,ma.content_type AS "contentType" FROM media_assets ma JOIN catalog_publications cp ON cp.product_id=$1 JOIN products p ON p.id=cp.product_id WHERE p.id=$1 AND p.status='启用' AND cp.published->'mediaIds' ? ma.id::text AND ma.id::text=$2 AND ma.kind='image' AND ma.content_type IN ('image/jpeg','image/png','image/webp','image/avif')`, [id, mediaId])).rows[0] || null;
    },
    close: () => pool.end(),
  };
}
function registerCatalogRoutes(app, { catalog, objectStorage }) {
  function route(method, url, handler, isPublic = false, bodyLimit = 128 * 1024) {
    app.route({ method, url, config: { publicCatalog: isPublic }, bodyLimit, handler: async (req, reply) => {
      reply.header('Cache-Control', 'no-store');
      if (!catalog) return reply.code(503).send({ error: '产品目录暂时不可用' });
      try { return await handler(req, reply); }
      catch (error) { return reply.code(error.statusCode || 500).send({ error: error.statusCode ? error.message : '产品目录操作失败' }); }
    } });
  }
  function language(req) { const lang = req.query.lang || 'en'; if (!LANGUAGES.includes(lang)) fail('不支持的语言'); return lang; }
  const xml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
  route('GET','/robots.txt',(req,reply)=>reply.type('text/plain; charset=utf-8').header('Cache-Control','public, max-age=3600').send(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /my\nDisallow: /dealer\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`),true);
  route('GET','/sitemap.xml',async(req,reply)=>{
    const alternates=[{lang:'en',path:'/'},{lang:'zh',path:'/www/zh'},{lang:'de',path:'/www/de'},{lang:'x-default',path:'/'}];
    const urlRow=(path,links=[])=>`<url><loc>${xml(new URL(path,SITE_ORIGIN).toString())}</loc>${links.map(link=>`<xhtml:link rel="alternate" hreflang="${xml(link.lang)}" href="${xml(new URL(link.path,SITE_ORIGIN).toString())}"/>`).join('')}</url>`;
    const products=await catalog.sitemapProducts(),catalogLanguages=LANGUAGES.filter(lang=>products.some(product=>product.languages.includes(lang))),catalogAlternates=catalogLanguages.map(lang=>({lang,path:`/catalog/${lang}`}));
    const urls=[...alternates.slice(0,3).map(link=>urlRow(link.path,alternates)),...catalogLanguages.map(lang=>urlRow(`/catalog/${lang}`,catalogAlternates))];
    for(const product of products)for(const lang of LANGUAGES.filter(code=>product.languages.includes(code)))urls.push(urlRow(`/catalog/${lang}/${encodeURIComponent(product.id)}`));
    reply.type('application/xml; charset=utf-8').header('Cache-Control','public, max-age=3600');
    return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.join('')}</urlset>`;
  },true);
  route('GET','/api/catalog/homepage',req=>catalog.homepage(language(req)),true);
  route('GET', '/api/catalog/products', req => { const page = Number(req.query.page || 1),kind=req.query.kind||null,search=String(req.query.q||'').trim(); if (!Number.isSafeInteger(page) || page < 1 || page > 10000) fail('页码无效'); if(kind&&!['vehicle','part'].includes(kind))fail('产品分类无效'); if(search.length>120)fail('搜索内容不能超过 120 个字符'); return catalog.list(language(req), page, kind, search); }, true);
  route('GET', '/api/catalog/products/:id', async (req, reply) => { const row = await catalog.get(req.params.id, language(req)); return row || reply.code(404).send({ error: '产品未发布或不存在' }); }, true);
  route('GET', '/api/catalog/products/:id/offers', req => catalog.offers(req.params.id,language(req)), true);
  route('GET', '/api/catalog/products/:id/images/:mediaId', async (req, reply) => {
    const media = await catalog.image(req.params.id, req.params.mediaId);
    if (!media) return reply.code(404).send({ error: '图片未发布或不存在' });
    if (!objectStorage) return reply.code(503).send({ error: '图片服务暂时不可用' });
    try { const obj = await objectStorage.get(media.key); return reply.header('X-Content-Type-Options', 'nosniff').type(media.contentType).send(obj.Body); }
    catch (_) { return reply.code(502).send({ error: '图片暂时不可用' }); }
  }, true);
  route('GET', '/api/storefront/offers', req => {if(req.user?.role!=='admin')fail('仅管理员可维护公开价格',403);return catalog.adminOffers()});
  route('POST', '/api/storefront/offers', (req,reply) => {if(req.user?.role!=='admin')fail('仅管理员可维护公开价格',403);return catalog.saveOffer(req.body||{}).then(row=>reply.code(201).send(row))});
  route('PUT', '/api/storefront/offers/:id', req => {if(req.user?.role!=='admin')fail('仅管理员可维护公开价格',403);return catalog.saveOffer(req.body||{},req.params.id)});
  route('GET','/api/site/homepage',req=>{if(req.user?.role!=='admin')fail('仅管理员可编辑官网首页',403);return catalog.homepageAdmin()});
  route('GET','/api/site/layout-draft',async req=>{if(req.user?.role!=='admin')fail('仅管理员可管理商城装修',403);return {data:await catalog.storefrontLayoutDraft()}});
  route('PUT','/api/site/layout-draft',req=>{if(req.user?.role!=='admin')fail('仅管理员可管理商城装修',403);return catalog.saveStorefrontLayoutDraft(req.body||{}).then(data=>({data}))},false,5*1024*1024);
  route('POST','/api/site/layout-draft/publish',req=>{if(req.user?.role!=='admin')fail('仅管理员可发布商城装修',403);return catalog.publishStorefrontLayoutDraft(req.body||{}).then(data=>({data}))},false,5*1024*1024);
  route('POST','/api/site/layout-draft/unpublish',req=>{if(req.user?.role!=='admin')fail('仅管理员可发布商城装修',403);return catalog.unpublishStorefrontLayout()});
  route('GET','/api/site/layout',async(req,reply)=>{
    const raw=typeof req.query.locale==='string'?req.query.locale.trim().toLowerCase():'';
    const locale=['zh','en','de'].includes(raw)?raw:'zh';
    const data=await catalog.publishedStorefrontLayout(locale);
    // 该语言未发布 → 404，让前台回退系统默认模板，而不是拿中文版式顶替
    if(!data)return reply.code(404).send({error:locale==='zh'?'官网首页尚未发布装修方案':`${locale} 版本尚未发布`});
    reply.header('Cache-Control','public, max-age=60');
    reply.header('Vary','Accept-Language');
    return data;
  },true);
  route('PUT','/api/site/homepage',req=>{if(req.user?.role!=='admin')fail('仅管理员可编辑官网首页',403);return catalog.saveHomepage(req.body||{})});
  route('POST','/api/site/homepage/publish',req=>{if(req.user?.role!=='admin')fail('仅管理员可编辑官网首页',403);return catalog.publishHomepage(req.body||{})});
  route('POST','/api/site/homepage/unpublish',req=>{if(req.user?.role!=='admin')fail('仅管理员可编辑官网首页',403);return catalog.unpublishHomepage(req.body||{})});
  route('GET', '/api/products/:id/publication', req => catalog.getDraft(req.params.id));
  for (const [method, suffix, action] of [['PUT', '', 'save'], ['POST', '/publish', 'publish'], ['POST', '/unpublish', 'unpublish']]) {
    route(method, '/api/products/:id/publication' + suffix, (req, reply) => {
      if (req.user?.role !== 'admin') return reply.code(403).send({ error: '仅管理员可发布产品' });
      return catalog[action](req.params.id, req.body || {});
    });
  }
}
module.exports = { createCatalogStore, registerCatalogRoutes, documentOf };
