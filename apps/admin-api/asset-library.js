'use strict';

// 统一素材库 API（P2）：media_assets + asset_links + asset_versions。
// kind 表示文件类型（image/video/other），category 表示业务分类（product/marketing/page）。
const { createHash } = require('node:crypto');
const { createPool } = require('./db-pool');
const { currentActor } = require('./audit-context');
const { isUuidv7, uuidv7 } = require('./uuidv7');
const { findLegacyUsages } = require('./media-assets');
const { CONTENT_TYPES, checkUpload } = require('./media-types');
const { thumbnailKey, makeThumbnail } = require('./asset-thumbnail');
const { buildZip } = require('./asset-zip');
const { revalidateStorefront } = require('./storefront-revalidate');
const isPublicAsset = a => a && a.visibility === 'public' && a.status === 'published';
const { readZipBody, createZipGate } = require('./asset-zip-guard');
const {
  sanitizeShortNameSegment,
  deriveVehicleShortName,
  explicitShortName,
  productDisplayName,
  PRODUCT_SHORT_NAME_SQL,
} = require('./product-short-name');

const CATEGORIES = ['product', 'marketing', 'page', 'other'];
const VISIBILITIES = ['public', 'internal'];
const STATUSES = ['draft', 'published', 'archived'];
// 暂时保留 STORE ZIP，限制单次原始字节及并发，避免内存峰值过高。
const MAX_ZIP_FILES = 60;
const MAX_ZIP_BYTES = 50 * 1024 * 1024;
const TARGET_TYPES = ['product', 'sku', 'part', 'page', 'campaign'];
const LINK_ROLES = ['hero', 'gallery', 'detail', 'package', 'certificate', 'drawing', 'banner', 'kv'];
const CHANNELS = ['product', 'storefront'];

// 产品素材的「用途」维度。用途以 folder 最后一段表达（兼容历史的「A1/主图」与新上传的「主图」），
// 产品归属始终以 asset_links.target_id=products.id 为准，绝不从文件名或用途反推。
const USAGES = [
  ['hero', '主图'], ['detail', '详情页'], ['scene', '场景图'], ['transparent', '透明底图'],
  ['technical', '技术图'], ['part', '零部件'], ['package', '包装'], ['manual', '说明书'], ['other', '其他'],
];
const USAGE_KEYS = USAGES.map(([key]) => key);
const USAGE_LABELS = Object.fromEntries(USAGES);
const USAGE_BY_LABEL = {
  '主图': 'hero', '首图': 'hero', '产品主图': 'hero', hero: 'hero',
  '详情页': 'detail', '详情': 'detail', '详情图': 'detail', detail: 'detail',
  '场景图': 'scene', '场景': 'scene', scene: 'scene',
  '透明底图': 'transparent', '透明底': 'transparent', transparent: 'transparent',
  '技术图': 'technical', '技术图纸': 'technical', '图纸': 'technical', technical: 'technical', drawing: 'technical',
  '零部件': 'part', '配件': 'part', '零配件': 'part', part: 'part',
  '包装': 'package', '包装图': 'package', package: 'package',
  '说明书': 'manual', '手册': 'manual', '使用说明书': 'manual', manual: 'manual',
  '其他': 'other', '其他素材': 'other', '杂项': 'other', other: 'other',
};
const ALL_USAGE_LABELS = Object.keys(USAGE_BY_LABEL);
const SHARED_ROOT = '通用素材';
const DEFAULT_VEHICLE_SUBFOLDERS = USAGES.map(([, label]) => label);
const NORMAL_VEHICLE_SQL = "p.kind='vehicle' AND p.deleted_at IS NULL AND p.status='启用'";
function buildVehicleFolderMap(products = []) {
  const counts = new Map();
  const candidates = new Map();
  for (const product of products) {
    const base = deriveVehicleShortName(product) || sanitizeShortNameSegment(product?.id || '未命名车型');
    candidates.set(product.id, base);
    counts.set(base, (counts.get(base) || 0) + 1);
  }
  const map = new Map();
  const used = new Set();
  for (const product of products) {
    const base = candidates.get(product.id);
    let label = base;
    if ((counts.get(base) || 0) > 1) {
      const cleanedName = sanitizeShortNameSegment(String(product.name || '').replace(/^ALSVID\s+/i, ''));
      label = cleanedName && !used.has(cleanedName) ? cleanedName : `${base} (${String(product.id).slice(0, 6)})`;
    }
    while (used.has(label)) label = `${base} (${String(product.id).slice(0, 6)})`;
    used.add(label);
    map.set(product.id, label);
  }
  return map;
}
function folderPrefixSql(col, param) {
  return `(${col}=${param} OR left(${col},length(${param})+1)=${param}||'/')`;
}
const brandCondition = (alias = '') => {
  const col = alias ? `${alias}.` : '';
  return `(${col}folder LIKE '品牌资产%' OR ${col}folder='品牌推广' OR ${col}folder='首页装修' OR (${col}category='page' AND NOT (${col}folder LIKE '资质证书%' OR ${col}folder LIKE '证书%')))`;
};
const certCondition = (alias = '') => {
  const col = alias ? `${alias}.` : '';
  return `(${col}kind='other' OR ${col}folder LIKE '资质证书%' OR ${col}folder LIKE '证书%')`;
};
// 用途 -> asset_links.role 的映射（role 枚举受数据库 CHECK 约束）
const USAGE_ROLE = {
  hero: 'hero', detail: 'detail', scene: 'gallery', transparent: 'gallery',
  technical: 'drawing', part: 'gallery', package: 'package', manual: 'gallery', other: 'gallery',
};
// 官网/商城把素材 id 直接写进 JSON 文本的表；用整行 ::text 扫描，自动覆盖后续新增列。
const USAGE_TABLES = ['catalog_publications', 'storefront_listings', 'storefront_listing_versions', 'site_pages', 'site_page_versions', 'storefront_layout_drafts'];

const ASSET_COLUMNS = 'id::text AS id,object_key AS "objectKey",checksum,file_name AS "fileName",content_type AS "contentType",kind,category,folder,size_bytes::bigint AS "sizeBytes",label,tags,langs,markets,visibility,status,created_by AS "createdBy",created_at AS "createdAt",updated_at AS "updatedAt"';
// 列表页附加字段：一次 SQL 带出产品关联、链接列表与引用状态，避免前端 N+1 请求。
const LIST_EXTRA = `
 (SELECT count(*)::int FROM asset_links al WHERE al.asset_id=media_assets.id) AS "linkCount",
 (SELECT count(*)::int FROM asset_links al WHERE al.asset_id=media_assets.id AND al.target_type='product') AS "productLinkCount",
 COALESCE((SELECT json_agg(json_build_object('id',p.id,'name',p.name,'model',p.model,'kind',p.kind,'shortName',${PRODUCT_SHORT_NAME_SQL('p')}) ORDER BY p.name,p.id)
   FROM asset_links al JOIN products p ON p.id=al.target_id
   WHERE al.asset_id=media_assets.id AND al.target_type='product'), '[]'::json) AS "linkedProducts",
 COALESCE((SELECT json_agg(json_build_object('id',al.id::text,'assetId',al.asset_id::text,'targetType',al.target_type,'targetId',al.target_id,'role',al.role,'channel',al.channel,'sortOrder',al.sort_order,'createdBy',al.created_by,'createdAt',al.created_at) ORDER BY al.channel,al.target_type,al.sort_order,al.created_at)
   FROM asset_links al WHERE al.asset_id=media_assets.id), '[]'::json) AS links
`;
const VERSION_COLUMNS = 'id::text AS id,asset_id::text AS "assetId",version,object_key AS "objectKey",checksum,file_name AS "fileName",content_type AS "contentType",size_bytes::bigint AS "sizeBytes",is_current AS "isCurrent",note,created_by AS "createdBy",created_at AS "createdAt"';
const LINK_COLUMNS = 'id::text AS id,asset_id::text AS "assetId",target_type AS "targetType",target_id AS "targetId",role,channel,sort_order AS "sortOrder",created_by AS "createdBy",created_at AS "createdAt"';

function fail(message, statusCode = 400, details) {
  throw Object.assign(new Error(message), { statusCode, ...(details ? { details } : {}) });
}
function oneOf(value, allowed, message) {
  if (!allowed.includes(value)) fail(message);
  return value;
}
function optionalText(value, max) {
  if (value == null) return '';
  if (typeof value !== 'string') fail('素材资料格式无效');
  return value.trim().slice(0, max);
}
function normalizeFolder(value) {
  const text = optionalText(value, 200);
  if (!text) return '';
  const parts = text.split('/').map(part => part.trim()).filter(Boolean);
  if (parts.some(part => part === '.' || part === '..' || /[\u0000-\u001f\u007f]/.test(part))) fail('目录名称无效');
  return parts.join('/');
}
function textList(value, { max = 20, maxLength = 40, mode = '' } = {}) {
  if (value == null) return [];
  if (!Array.isArray(value)) fail('素材标签格式无效');
  const result = [];
  for (const item of value) {
    if (typeof item !== 'string') fail('素材标签格式无效');
    const text = item.trim().slice(0, maxLength);
    if (!text) continue;
    const normalized = mode === 'upper' ? text.toUpperCase() : mode === 'lower' ? text.toLowerCase() : text;
    if (/[\u0000-\u001f\u007f]/.test(normalized)) fail('素材标签含有不支持的字符');
    if (!result.includes(normalized)) result.push(normalized);
  }
  if (result.length > max) fail(`标签最多 ${max} 项`);
  return result;
}
function headerText(value, max) {
  try { return decodeURIComponent(String(value || '')).trim().slice(0, max); }
  catch (_) { return ''; }
}
function metaOf(req) {
  const raw = req.headers['x-meta'];
  if (!raw) return {};
  if (String(raw).length > 4096) fail('素材信息过长');
  let parsed;
  try { parsed = JSON.parse(decodeURIComponent(String(raw))); }
  catch (_) { fail('素材信息格式无效'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail('素材信息格式无效');
  return parsed;
}
function integer(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(number)));
}
function unique(values) { return [...new Set(values)]; }

// 下载文件名：历史素材的 file_name 有不带后缀的（早期上传没保留扩展名），
// 直接拿它当附件名，浏览器会落一个「无格式文件」，双击打不开。
// 这里按 Content-Type 补齐扩展名，并同时给出 ASCII filename 与 UTF-8 filename* 两种写法，
// 兼容老浏览器；ASCII 那一份做严格白名单，避免引号/换行把响应头劈开。
const EXT_BY_TYPE = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif',
  'image/gif': '.gif', 'image/svg+xml': '.svg',
  'video/mp4': '.mp4', 'video/webm': '.webm', 'application/pdf': '.pdf',
};
function downloadName(fileName, contentType) {
  const raw = String(fileName || '').trim().replace(/[\\/\u0000-\u001f\u007f]/g, '_').slice(0, 180);
  const base = raw || 'asset';
  const ext = EXT_BY_TYPE[String(contentType || '').toLowerCase()] || '';
  if (!ext || /\.[A-Za-z0-9]{1,5}$/.test(base)) return base;
  return base + ext;
}
function contentDisposition(type, fileName, contentType) {
  const name = downloadName(fileName, contentType);
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_') || 'asset';
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
function folderTail(column) { return `regexp_replace(${column},'^.*/','')`; }
function usageOfFolder(folder) {
  const tail = String(folder || '').split('/').map(part => part.trim()).filter(Boolean).pop() || '';
  return USAGE_BY_LABEL[tail] || '';
}
function isSharedFolder(folder) {
  const text = String(folder || '').trim();
  return text === SHARED_ROOT || text.startsWith(`${SHARED_ROOT}/`);
}
// 上传/编辑时把结构化用途与归属车型写回 folder（如 A1/主图）；兼容直接传 folder 的旧调用。
function resolveFolder(meta = {}, fallback = '', vehicleRoot = '') {
  const usage = meta.usage == null || meta.usage === '' ? '' : oneOf(meta.usage, USAGE_KEYS, '素材用途无效');
  const shared = meta.shared === true || meta.shared === '1' || meta.shared === 'true';
  const cleanVehicleRoot = sanitizeShortNameSegment(vehicleRoot);
  const explicit = meta.folder === undefined ? '' : normalizeFolder(meta.folder);
  if (shared) return usage ? `${SHARED_ROOT}/${USAGE_LABELS[usage]}` : SHARED_ROOT;
  if (explicit) {
    if (explicit.includes('/')) {
      if (cleanVehicleRoot && (explicit === '原始素材' || explicit.startsWith('原始素材/'))) {
        const tail = explicit === '原始素材' ? (usage ? USAGE_LABELS[usage] : '') : explicit.slice('原始素材/'.length);
        return tail ? `${cleanVehicleRoot}/${tail}` : cleanVehicleRoot;
      }
      return explicit;
    }
    if (cleanVehicleRoot) return `${cleanVehicleRoot}/${usage ? USAGE_LABELS[usage] : explicit}`;
    return explicit;
  }
  if (usage) {
    if (cleanVehicleRoot) return `${cleanVehicleRoot}/${USAGE_LABELS[usage]}`;
    if (meta.category === 'page') return `品牌资产/${USAGE_LABELS[usage]}`;
    if (meta.category === 'marketing') return `营销推广/${USAGE_LABELS[usage]}`;
    if (meta.category === 'other') return `资质证书/${USAGE_LABELS[usage]}`;
    return `原始素材/${USAGE_LABELS[usage]}`;
  }
  if (cleanVehicleRoot) return cleanVehicleRoot;
  return normalizeFolder(fallback);
}

// 业务来源筛选：同时兼容历史「原始素材/*」与新版「<车型>/<用途>」（如 A1/主图）目录结构。
function assetViewFilter(view) {
  if (!view) return '';
  const storefrontFolders = "(folder='首页装修' OR folder='品牌推广' OR folder='商城素材' OR folder LIKE '商城素材/%' OR folder='品牌资产' OR folder LIKE '品牌资产/%')";
  const certFolders = "(folder='资质证书' OR folder LIKE '资质证书/%' OR folder='证书' OR folder LIKE '证书/%')";
  const original = `(category='product' AND NOT ${storefrontFolders} AND NOT ${certFolders})`;
  if (view === 'original') return original;
  if (view === 'storefront') return `((category='page' OR ${storefrontFolders}) AND NOT ${certFolders})`;
  if (view === 'marketing') return "category='marketing'";
  fail('素材业务分类无效');
}

function createAssetLibraryStore(url, objectStorage) {
  const pool = createPool(url, { max: 3, connectionTimeoutMillis: 10000 });

  async function tx(fn) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  }
  async function audit(client, action, target, before, after) {
    await client.query('INSERT INTO audit_log(actor,action,target,before_json,after_json) VALUES($1,$2,$3,$4,$5)', [
      currentActor(), action, target, before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after),
    ]);
  }
  // Dealer publication is independent of public website visibility. Only the
  // explicitly approved current checksum can be downloaded; replacements require approval again.
  async function dealerCompany(user){
    if(user?.role!=='dealer'||!user.id)fail('经销商账号不可用',403);
    const row=(await pool.query(`SELECT m.id,m.company_id AS "companyId",m.dealer_user_uuid AS "dealerUserUuid",m.started_at AS "startedAt" FROM dealer_company_memberships m JOIN app_users u ON u.entity_uuid=m.dealer_user_uuid WHERE u.id=$1 AND u.enabled AND u.role='dealer' AND m.ended_at IS NULL`,[user.id])).rows[0];
    if(!row)fail('账号尚未关联有效企业',403);return row;
  }
  const dealerAssetFields='a.id::text AS id,a.label,a.file_name AS "fileName",a.content_type AS "contentType",a.size_bytes::text AS "sizeBytes",a.langs,a.markets,a.tags,a.folder,a.updated_at AS "updatedAt"';
  const dealerAssetScope="a.category='marketing' AND a.status='published' AND a.content_type IN ('image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','application/pdf') AND p.enabled AND p.checksum=a.checksum";
  const dealerActorScope="EXISTS(SELECT 1 FROM dealer_company_memberships m JOIN app_users u ON u.entity_uuid=m.dealer_user_uuid WHERE m.id=$1 AND m.ended_at IS NULL AND u.id=$2 AND u.enabled AND u.role='dealer')";
  async function load(id, client = pool) {
    if (!isUuidv7(id)) fail('素材不存在', 404);
    const row = (await client.query(`SELECT ${ASSET_COLUMNS} FROM media_assets WHERE id=$1`, [id])).rows[0];
    if (!row) fail('素材不存在', 404);
    return row;
  }
  async function enrichLinks(links) {
    const productIds = unique(links.filter(link => ['product', 'part'].includes(link.targetType)).map(link => link.targetId));
    const skuCodes = unique(links.filter(link => link.targetType === 'sku').map(link => link.targetId));
    const productNames = new Map();
    if (productIds.length) {
      const rows = (await pool.query('SELECT id,name,model,kind,specs FROM products WHERE id = ANY($1)', [productIds])).rows;
      for (const row of rows) productNames.set(row.id, productDisplayName(row));
    }
    const skus = new Map();
    if (skuCodes.length) {
      const rows = (await pool.query('SELECT s.code,s.spec,s.color_code AS "colorCode",p.name AS "productName",p.model,p.kind,p.specs FROM skus s LEFT JOIN products p ON p.id=s.product_id WHERE s.code = ANY($1)', [skuCodes])).rows;
      for (const row of rows) {
        skus.set(row.code, {
          ...row,
          productName: productDisplayName({ kind: row.kind, name: row.productName, model: row.model, specs: row.specs }),
        });
      }
    }
    return links.map(link => {
      if (link.targetType === 'product' || link.targetType === 'part') return { ...link, targetLabel: productNames.get(link.targetId) || '' };
      if (link.targetType === 'sku') {
        const sku = skus.get(link.targetId);
        return {
          ...link,
          targetLabel: sku ? [sku.productName, sku.spec, sku.colorCode].filter(Boolean).join(' ') : '',
          skuSpec: sku?.spec || '',
          colorCode: sku?.colorCode || '',
        };
      }
      return { ...link, targetLabel: '' };
    });
  }
  async function targetExists(targetType, targetId) {
    if (targetType === 'product' || targetType === 'part') {
      return !!(await pool.query('SELECT 1 FROM products WHERE id=$1', [targetId])).rowCount;
    }
    if (targetType === 'sku') return !!(await pool.query('SELECT 1 FROM skus WHERE code=$1', [targetId])).rowCount;
    return true;
  }

  // 批量检测官网/商城 JSON 文本引用，返回 Map<assetId, 引用行数>。
  // 整行 ::text 扫描可覆盖 published/html/css/translations 等后续新增列，避免漏报。
  // 用一条 MATERIALIZED CTE 把 5 张表的文本只物化一次，避免逐表 × 逐素材重复转换整行。
  async function legacyUsageCounts(ids) {
    const counts = new Map();
    if (!ids.length) return counts;
    const docs = USAGE_TABLES.map(table => `SELECT t::text AS txt FROM ${table} t`).join(' UNION ALL ');
    const rows = (await pool.query(
      `WITH docs AS MATERIALIZED (${docs})
       SELECT u.id,count(*) FILTER (WHERE position(u.id in d.txt)>0)::int AS n
       FROM unnest($1::text[]) u(id) CROSS JOIN docs d
       GROUP BY u.id`,
      [ids]
    )).rows;
    for (const row of rows) if (Number(row.n) > 0) counts.set(row.id, Number(row.n));
    return counts;
  }

  // 引用位置统计：素材被「谁」取用。
  // 链路是 整车产品信息 → 素材库 → 商品首页 / 商品详情页，
  // 首页与详情页通过 imageId / mediaIds 引用 media_assets.id，所以引用只能从这两类发布记录里反查：
  //   home   = site_pages.page_type='home'（首页装修草稿 + 已发布）
  //   detail = 商品详情模板 + 商品列表发布记录 + 商品发布记录
  async function referenceCounts(ids) {
    const map = new Map();
    if (!ids.length) return map;
    const rows = (await pool.query(
      `WITH docs AS (
         SELECT 'home' AS loc, coalesce(draft::text,'') || ' ' || coalesce(published::text,'') AS txt
           FROM site_pages WHERE page_type='home'
         UNION ALL
         SELECT 'detail', coalesce(draft::text,'') || ' ' || coalesce(published::text,'')
           FROM site_pages WHERE page_type='product_template'
         UNION ALL
         SELECT 'detail', coalesce(draft::text,'') || ' ' || coalesce(published::text,'')
           FROM storefront_listings
         UNION ALL
         SELECT 'detail', coalesce(draft::text,'') || ' ' || coalesce(published::text,'')
           FROM catalog_publications
       )
       SELECT u.id AS id, d.loc AS loc, count(*)::int AS n
         FROM unnest($1::text[]) u(id) JOIN docs d ON position(u.id in d.txt) > 0
        GROUP BY 1,2`,
      [ids]
    )).rows;
    for (const row of rows) {
      const entry = map.get(row.id) || { home: 0, detail: 0 };
      entry[row.loc] = (entry[row.loc] || 0) + Number(row.n);
      map.set(row.id, entry);
    }
    return map;
  }

  async function isDesignFrozen(client, id, objectKey) {
    // site_page_versions.deleted_at 不在任何迁移里（101 建表无此列），引用它会让
    // 素材详情对所有素材 500（42703）。这里不按 deleted_at 过滤：软删的历史版本
    // 仍算锁定，只会更保守，不会放行覆盖正式页面引用的图。补列迁移待 CX23
    // schema 批准（维护窗口执行后更新宿主机批准摘要）再单独提交，不随代码发布。
    return Boolean( (await client.query(`SELECT 1 FROM (
      SELECT document::text AS reference FROM storefront_listing_versions
      UNION ALL SELECT published::text FROM storefront_listings WHERE published IS NOT NULL
      UNION ALL SELECT snapshot::text FROM site_page_versions
      UNION ALL SELECT published::text FROM site_pages WHERE published IS NOT NULL
    ) saved WHERE position($1 in saved.reference)>0 OR position($2 in saved.reference)>0 LIMIT 1`,[id,objectKey])).rowCount);
  }
  async function assertNotFrozen(client,id,objectKey) {
    if(await isDesignFrozen(client,id,objectKey))fail('这张素材已被正式页面或历史版本锁定。请上传为新素材，再另存新版，勿覆盖旧版。',409);
  }

  async function fetchActiveVehicles(client = pool) {
    const rows = (await client.query(`
      SELECT p.id,p.name,p.model,p.kind,p.status,p.specs
      FROM products p
      WHERE ${NORMAL_VEHICLE_SQL}
      ORDER BY COALESCE(NULLIF(trim(p.model),''),p.name),p.name,p.id`)).rows;
    const folderMap = buildVehicleFolderMap(rows);
    return {
      rows: rows.map(row => ({
        id: row.id,
        name: row.name,
        model: row.model,
        kind: row.kind,
        status: row.status,
        shortName: explicitShortName(row) || folderMap.get(row.id) || '',
        folderRoot: folderMap.get(row.id) || '',
      })),
      folderMap,
    };
  }
  async function resolveVehicleFolderRoot(client, productId) {
    const id = String(productId || '').trim();
    if (!id) return '';
    const { folderMap } = await fetchActiveVehicles(client);
    return folderMap.get(id) || '';
  }
  async function inferLinkedVehicleRoot(client, assetId) {
    const rows = (await client.query(`SELECT l.target_id AS "targetId" FROM asset_links l WHERE l.asset_id=$1 AND l.target_type='product'`, [assetId])).rows;
    if (!rows.length) return '';
    const { folderMap } = await fetchActiveVehicles(client);
    const activeTargets = [...new Set(rows.map(r => r.targetId).filter(pid => folderMap.has(pid)))];
    return activeTargets.length === 1 ? (folderMap.get(activeTargets[0]) || '') : '';
  }

  // 产品维度索引：严格从「产品研发」正常启用整车产品出发，自动构建各车型主文件夹与标准子目录。
  async function productIndex() {
    const activeVehicles = await fetchActiveVehicles();
    const vehicleIds = activeVehicles.rows.map(row => row.id);
    const vehicleRoots = activeVehicles.rows.map(row => row.folderRoot);
    const unclassifiedSql = `NOT EXISTS (SELECT 1 FROM asset_links l WHERE l.asset_id=a.id AND l.target_type='product')
      AND NOT (a.folder='${SHARED_ROOT}' OR a.folder LIKE '${SHARED_ROOT}/%')
      AND NOT ${brandCondition('a')}
      AND NOT ${certCondition('a')}`;
    const [categories, kinds, vehicleStats, allUsageRows, special] = await Promise.all([
      pool.query('SELECT category,count(*)::int AS total FROM media_assets GROUP BY category'),
      pool.query('SELECT kind,count(*)::int AS total FROM media_assets GROUP BY kind'),
      vehicleIds.length
        ? pool.query(`
            WITH vehicles AS (SELECT * FROM unnest($1::text[], $2::text[]) AS v(id, folder_root))
            SELECT v.id AS "productId",
                   a.folder,
                   a.kind AS "assetKind",
                   count(DISTINCT a.id)::int AS total
            FROM vehicles v
            JOIN media_assets a ON (
              EXISTS (SELECT 1 FROM asset_links l WHERE l.asset_id=a.id AND l.target_type='product' AND l.target_id=v.id)
              OR ${folderPrefixSql('a.folder', 'v.folder_root')}
            )
            GROUP BY 1,2,3`, [vehicleIds, vehicleRoots])
        : Promise.resolve({ rows: [] }),
      pool.query(`SELECT ${folderTail('folder')} AS label,count(*)::int AS total FROM media_assets GROUP BY 1`),
      pool.query(`
        SELECT
          count(*)::int AS "allTotal",
          count(*) FILTER (WHERE ${unclassifiedSql})::int AS "unclassified",
          count(*) FILTER (WHERE a.folder='${SHARED_ROOT}' OR a.folder LIKE '${SHARED_ROOT}/%')::int AS "shared",
          count(*) FILTER (WHERE ${brandCondition('a')})::int AS "brand",
          count(*) FILTER (WHERE ${certCondition('a')})::int AS "cert"
        FROM media_assets a`),
    ]);
    const usageMap = {}, productTotals = {}, customFoldersByProduct = {}, globalUsage = {};
    for (const row of vehicleStats.rows) {
      const pid = row.productId;
      if (!pid) continue;
      const count = Number(row.total || 0);
      const folder = String(row.folder || '').trim();
      const tail = folder.split('/').map(s => s.trim()).filter(Boolean).pop() || '';
      const key = USAGE_BY_LABEL[tail] || 'uncategorized';
      productTotals[pid] = (productTotals[pid] || 0) + count;
      usageMap[pid] = usageMap[pid] || {};
      usageMap[pid][key] = (usageMap[pid][key] || 0) + count;
      if (row.assetKind === 'video') usageMap[pid].video = (usageMap[pid].video || 0) + count;
      if (row.assetKind === 'other') usageMap[pid].other_doc = (usageMap[pid].other_doc || 0) + count;
      const folderRoot = activeVehicles.folderMap.get(pid) || '';
      if (folderRoot && folder.startsWith(`${folderRoot}/`)) {
        const subName = folder.slice(folderRoot.length + 1);
        if (subName && !DEFAULT_VEHICLE_SUBFOLDERS.includes(subName)) {
          customFoldersByProduct[pid] = customFoldersByProduct[pid] || new Map();
          customFoldersByProduct[pid].set(folder, (customFoldersByProduct[pid].get(folder) || 0) + count);
        }
      }
    }
    for (const row of allUsageRows.rows) {
      const key = USAGE_BY_LABEL[String(row.label || '').trim()] || 'uncategorized';
      globalUsage[key] = (globalUsage[key] || 0) + Number(row.total);
    }
    return {
      total: Number(special.rows[0]?.allTotal || 0),
      products: activeVehicles.rows.map(row => {
        const usages = usageMap[row.id] || {};
        const defaultSubfolders = USAGES.map(([key, label]) => ({
          key,
          label,
          path: `${row.folderRoot}/${label}`,
          total: Number(usages[key] || 0),
          isDefault: true,
        }));
        const extraSubfolders = customFoldersByProduct[row.id]
          ? [...customFoldersByProduct[row.id].entries()].map(([folderPath, count]) => ({
              key: 'custom',
              label: folderPath.slice(row.folderRoot.length + 1),
              path: folderPath,
              total: Number(count || 0),
              isDefault: false,
            }))
          : [];
        return {
          ...row,
          total: Number(productTotals[row.id] || 0),
          usages,
          subfolders: [...defaultSubfolders, ...extraSubfolders],
        };
      }),
      categories: Object.fromEntries(categories.rows.map(row => [row.category, Number(row.total)])),
      kinds: Object.fromEntries(kinds.rows.map(row => [row.kind, Number(row.total)])),
      globalUsage,
      shared: Number(special.rows[0]?.shared || 0),
      unclassified: Number(special.rows[0]?.unclassified || 0),
      brand: Number(special.rows[0]?.brand || 0),
      cert: Number(special.rows[0]?.cert || 0),
      usages: USAGES.map(([key, label]) => ({ key, label })),
    };
  }

  return {
    productIndex,
    async syncVehicleFolders() {
      return tx(async client => {
        const activeVehicles = await fetchActiveVehicles(client);
        const { folderMap } = activeVehicles;
        const rows = (await client.query(`
          SELECT a.id::text AS id,a.folder,a.category,a.kind,a.label,
                 COALESCE(array_agg(DISTINCT l.target_id) FILTER (WHERE l.target_type='product'),'{}'::text[]) AS "productIds"
          FROM media_assets a
          LEFT JOIN asset_links l ON l.asset_id=a.id AND l.target_type='product'
          WHERE a.category='product'
          GROUP BY a.id,a.folder,a.category,a.kind,a.label
          ORDER BY a.id`)).rows;
        const updated = [];
        let skippedMultiVehicle = 0;
        for (const row of rows) {
          const current = String(row.folder || '').trim();
          if (isSharedFolder(current)) continue;
          if (/^(?:品牌资产|品牌推广|首页装修|资质证书|证书)(?:\/|$)/.test(current)) continue;
          const activeTargets = (row.productIds || []).filter(pid => folderMap.has(pid));
          if (activeTargets.length > 1) { skippedMultiVehicle += 1; continue; }
          if (activeTargets.length !== 1) continue;
          const targetRoot = folderMap.get(activeTargets[0]);
          if (!targetRoot) continue;
          if (current === targetRoot || current.startsWith(`${targetRoot}/`)) continue;
          const usageKey = usageOfFolder(current) || (current.includes('透明') ? 'transparent' : '') || 'other';
          const usageLabel = USAGE_LABELS[usageKey] || '其他';
          const nextFolder = `${targetRoot}/${usageLabel}`;
          if (nextFolder === current) continue;
          await client.query('UPDATE media_assets SET folder=$2,updated_at=now() WHERE id=$1', [row.id, nextFolder]);
          await audit(client, 'asset.sync-vehicle-folder', `assets/${row.id}`, { folder: current }, { folder: nextFolder, vehicleId: activeTargets[0], vehicleRoot: targetRoot });
          updated.push({ id: row.id, label: row.label, before: current, after: nextFolder, vehicleRoot: targetRoot });
        }
        return {
          syncedVehicles: activeVehicles.rows.map(v => ({
            id: v.id, name: v.name, model: v.model, folderRoot: v.folderRoot,
            subfolders: DEFAULT_VEHICLE_SUBFOLDERS.map(label => `${v.folderRoot}/${label}`),
          })),
          normalizedAssets: updated.length,
          skippedMultiVehicle,
          items: updated,
        };
      });
    },
    async folders(query = {}) {
      const category = query.category ? oneOf(query.category, CATEGORIES, '素材分类无效') : '';
      const view = assetViewFilter(query.assetView);
      const values = category ? [category] : [];
      const filters = [category ? 'category=$1' : '', view].filter(Boolean);
      if (query.productId) {
        const pid = String(query.productId).trim().slice(0, 200);
        const vehicleRoot = await resolveVehicleFolderRoot(pool, pid);
        values.push(pid);
        const pidIdx = values.length;
        if (vehicleRoot) {
          values.push(vehicleRoot);
          const rootIdx = values.length;
          filters.push(`(EXISTS (SELECT 1 FROM asset_links pl WHERE pl.asset_id=media_assets.id AND pl.target_type='product' AND pl.target_id=$${pidIdx}) OR ${folderPrefixSql('media_assets.folder', `$${rootIdx}`)})`);
        } else {
          filters.push(`EXISTS (SELECT 1 FROM asset_links pl WHERE pl.asset_id=media_assets.id AND pl.target_type='product' AND pl.target_id=$${pidIdx})`);
        }
      }
      if (query.scope === 'shared') filters.push(`(folder='${SHARED_ROOT}' OR folder LIKE '${SHARED_ROOT}/%')`);
      else if (query.scope === 'unclassified') filters.push(`NOT EXISTS (SELECT 1 FROM asset_links ul WHERE ul.asset_id=media_assets.id AND ul.target_type='product') AND NOT (folder='${SHARED_ROOT}' OR folder LIKE '${SHARED_ROOT}/%') AND NOT ${brandCondition()} AND NOT ${certCondition()}`);
      else if (query.scope === 'brand') filters.push(brandCondition());
      else if (query.scope === 'cert') filters.push(certCondition());
      const rows = (await pool.query(
        `SELECT folder,count(*)::int AS total FROM media_assets ${filters.length ? 'WHERE '+filters.join(' AND ') : ''} GROUP BY folder ORDER BY folder`,
        values
      )).rows;
      return { items: rows };
    },

    async list(query = {}) {
      const filters = [], values = [];
      const view = assetViewFilter(query.assetView);
      if (view) filters.push(view);
      if (query.kind) { values.push(oneOf(query.kind, ['image', 'video', 'other'], '素材类型无效')); filters.push(`kind=$${values.length}`); }
      if (query.category) { values.push(oneOf(query.category, CATEGORIES, '素材分类无效')); filters.push(`category=$${values.length}`); }
      if (query.folder) { values.push(normalizeFolder(query.folder)); filters.push(`folder=$${values.length}`); }
      if (query.unfiled === '1') filters.push(`folder=''`);
      if (query.folderPrefix) { values.push(normalizeFolder(query.folderPrefix)); filters.push(folderPrefixSql('folder', `$${values.length}`)); }
      if (query.status) { values.push(oneOf(query.status, STATUSES, '素材状态无效')); filters.push(`status=$${values.length}`); }
      if (query.visibility) { values.push(oneOf(query.visibility, VISIBILITIES, '素材可见性无效')); filters.push(`visibility=$${values.length}`); }
      if (query.tag) { values.push(String(query.tag).trim()); filters.push(`$${values.length} = ANY(tags)`); }
      if (query.lang) { values.push(String(query.lang).trim().toLowerCase()); filters.push(`$${values.length} = ANY(langs)`); }
      if (query.market) { values.push(String(query.market).trim().toUpperCase()); filters.push(`$${values.length} = ANY(markets)`); }
      // 按产品 ID 筛选（产品维度的主入口，支持 asset_links 或 <车型>/* 真实目录）
      if (query.productId) {
        const pid = String(query.productId).trim().slice(0, 200);
        const vehicleRoot = await resolveVehicleFolderRoot(pool, pid);
        values.push(pid);
        const pidIdx = values.length;
        if (vehicleRoot) {
          values.push(vehicleRoot);
          const rootIdx = values.length;
          filters.push(`(EXISTS (SELECT 1 FROM asset_links pl WHERE pl.asset_id=media_assets.id AND pl.target_type='product' AND pl.target_id=$${pidIdx}) OR ${folderPrefixSql('media_assets.folder', `$${rootIdx}`)})`);
        } else {
          filters.push(`EXISTS (SELECT 1 FROM asset_links pl WHERE pl.asset_id=media_assets.id AND pl.target_type='product' AND pl.target_id=$${pidIdx})`);
        }
      }
      // 归属范围：通用素材 / 待分类 / 已关联产品 / 品牌 / 证书
      if (query.scope === 'shared') filters.push(`(folder='${SHARED_ROOT}' OR folder LIKE '${SHARED_ROOT}/%')`);
      else if (query.scope === 'unclassified') filters.push(`NOT EXISTS (SELECT 1 FROM asset_links ul WHERE ul.asset_id=media_assets.id AND ul.target_type='product') AND NOT (folder='${SHARED_ROOT}' OR folder LIKE '${SHARED_ROOT}/%') AND NOT ${brandCondition()} AND NOT ${certCondition()}`);
      else if (query.scope === 'brand') filters.push(brandCondition());
      else if (query.scope === 'cert') filters.push(certCondition());
      else if (query.scope === 'linked') filters.push(`EXISTS (SELECT 1 FROM asset_links ul WHERE ul.asset_id=media_assets.id AND ul.target_type='product')`);
      // 用途 TAB：folder 最后一段匹配；uncategorized 表示不在已知用途词表内
      if (query.usage === 'uncategorized') {
        values.push(ALL_USAGE_LABELS);
        filters.push(`NOT (${folderTail('media_assets.folder')} = ANY($${values.length}::text[]))`);
      } else if (query.usage) {
        const key = oneOf(query.usage, USAGE_KEYS, '素材用途无效');
        values.push(ALL_USAGE_LABELS.filter(label => USAGE_BY_LABEL[label] === key));
        filters.push(`${folderTail('media_assets.folder')} = ANY($${values.length}::text[])`);
      }
      const targetType = typeof query.targetType === 'string' ? query.targetType.trim() : '';
      const targetId = typeof query.targetId === 'string' ? query.targetId.trim().slice(0, 200) : '';
      if (targetType) {
        oneOf(targetType, TARGET_TYPES, '关联对象类型无效');
        if (!targetId) fail('请指定关联对象');
        values.push(targetType); const typeIndex = values.length;
        values.push(targetId); const idIndex = values.length;
        let channelSql = '';
        if (query.channel) { values.push(oneOf(query.channel, CHANNELS, '关联渠道无效')); channelSql = ` AND l.channel=$${values.length}`; }
        filters.push(`EXISTS (SELECT 1 FROM asset_links l WHERE l.asset_id=media_assets.id AND l.target_type=$${typeIndex} AND l.target_id=$${idIndex}${channelSql})`);
      }
      const search = typeof query.q === 'string' ? query.q.trim().toLowerCase().slice(0, 120) : '';
      if (search) {
        values.push(search); const index = values.length;
        filters.push(`(position($${index} in lower(file_name))>0 OR position($${index} in lower(label))>0
          OR EXISTS (SELECT 1 FROM unnest(tags) t WHERE position($${index} in lower(t))>0)
          OR EXISTS (SELECT 1 FROM asset_links l WHERE l.asset_id=media_assets.id AND position($${index} in lower(l.target_id))>0))`);
      }
      // 引用位置筛选：首页 / 商品详情页 / 未被引用。
      // 这两个位置都是「取用方」，素材本身的车型归属看 asset_links（来自整车产品信息）。
      const refView = ['home', 'detail', 'none'].includes(String(query.ref || '')) ? String(query.ref) : '';
      if (refView) {
        const allIds = (await pool.query('SELECT id::text AS id FROM media_assets')).rows.map(row => row.id);
        const refMap = await referenceCounts(allIds);
        const allow = allIds.filter(id => {
          const entry = refMap.get(id) || { home: 0, detail: 0 };
          if (refView === 'none') return !entry.home && !entry.detail;
          return Number(entry[refView] || 0) > 0;
        });
        values.push(allow);
        filters.push(`id::text = ANY($${values.length}::text[])`);
      }
      const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
      const page = integer(query.page, 1, 1, 100000);
      const pageSize = integer(query.pageSize, 50, 1, 100);
      values.push(pageSize); const limitIndex = values.length;
      values.push((page - 1) * pageSize); const offsetIndex = values.length;
      const rows = (await pool.query(
        `SELECT ${ASSET_COLUMNS},${LIST_EXTRA},count(*) OVER()::int AS total FROM media_assets ${where} ORDER BY created_at DESC,id DESC LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
        values
      )).rows;
      const total = rows.length ? rows[0].total : 0;
      const legacy = await legacyUsageCounts(rows.map(row => row.id));
      const refs = await referenceCounts(rows.map(row => row.id));
      return {
        items: rows.map(({ total: _total, ...row }) => {
          const usage = usageOfFolder(row.folder);
          return {
            ...row,
            links: Array.isArray(row.links) ? row.links : [],
            usage,
            usageLabel: USAGE_LABELS[usage] || '未分类',
            shared: isSharedFolder(row.folder),
            legacyRefCount: legacy.get(row.id) || 0,
            refs: refs.get(row.id) || { home: 0, detail: 0 },
          };
        }),
        total, page, pageSize,
      };
    },

    async detail(id) {
      const asset = await load(id);
      const links = (await pool.query(`SELECT ${LINK_COLUMNS} FROM asset_links WHERE asset_id=$1 ORDER BY channel,target_type,sort_order,created_at`, [id])).rows;
      const versions = (await pool.query(`SELECT ${VERSION_COLUMNS} FROM asset_versions WHERE asset_id=$1 ORDER BY version DESC`, [id])).rows;
      const legacy = await legacyUsageCounts([id]);
      const refs = await referenceCounts([id]);
      return {
        ...asset,
        usage: usageOfFolder(asset.folder),
        usageLabel: USAGE_LABELS[usageOfFolder(asset.folder)] || '未分类',
        shared: isSharedFolder(asset.folder),
        legacyRefCount: legacy.get(id) || 0,
        refs: refs.get(id) || { home: 0, detail: 0 },
        links: await enrichLinks(links), versions, frozenForDesign:await isDesignFrozen(pool,id,asset.objectKey),
      };
    },

    async upload({ contentType, fileName, meta, body, trustedHomeSvg = false }) {
      if (!objectStorage) fail('对象存储尚未配置', 503);
      const type = checkUpload(contentType, body, { trustedHomeSvg });
      if (meta.category == null) fail('请选择素材分类');
      const category = oneOf(meta.category, CATEGORIES, '素材分类无效');
      const status = meta.status == null ? 'draft' : oneOf(meta.status, STATUSES, '素材状态无效');
      const visibility = meta.visibility == null ? 'internal' : oneOf(meta.visibility, VISIBILITIES, '素材可见性无效');
      const vehicleRoot = meta.productId && category === 'product' ? await resolveVehicleFolderRoot(pool, meta.productId) : '';
      const folder = resolveFolder(meta, '', vehicleRoot);
      const label = optionalText(meta.label, 200);
      const tags = textList(meta.tags);
      const langs = textList(meta.langs, { mode: 'lower' });
      const markets = textList(meta.markets, { mode: 'upper' });
      const checksum = createHash('sha256').update(body).digest('hex');

      const existing = (await pool.query(`SELECT ${ASSET_COLUMNS} FROM media_assets WHERE checksum=$1`, [checksum])).rows[0];
      if (existing) return { asset: await mergeReused(existing, { label, folder, tags, langs, markets }), reused: true };

      const id = uuidv7(), key = `media/${id}`;
      await objectStorage.put({ key, contentType, body });
      try {
        const head = await objectStorage.head(key);
        if (!head || Number(head.size) !== body.length) throw new Error('素材上传校验失败');
        const asset = await tx(async client => {
          const row = (await client.query(
            `INSERT INTO media_assets(id,object_key,checksum,file_name,content_type,kind,category,folder,size_bytes,label,created_by,tags,langs,markets,visibility,status)
             VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING ${ASSET_COLUMNS}`,
            [id, key, checksum, optionalText(fileName, 200), contentType, type.kind, category, folder, body.length, label, currentActor(), tags, langs, markets, visibility, status]
          )).rows[0];
          await client.query(`INSERT INTO asset_versions(asset_id,version,object_key,checksum,file_name,content_type,size_bytes,is_current,note,created_by)
            VALUES($1,1,$2,$3,$4,$5,$6,true,'初始版本',$7)`, [id, key, checksum, row.fileName, contentType, body.length, currentActor()]);
          await audit(client, 'asset.upload', `assets/${id}`, null, row);
          return row;
        });
        return { asset, reused: false };
      } catch (error) {
        await objectStorage.remove(key).catch(() => {});
        if (error.code === '23505') {
          const raced = (await pool.query(`SELECT ${ASSET_COLUMNS} FROM media_assets WHERE checksum=$1`, [checksum])).rows[0];
          if (raced) return { asset: await mergeReused(raced, { label, folder, tags, langs, markets }), reused: true };
        }
        throw error;
      }
    },

    async replace(id, { contentType, fileName, note, meta, body }) {
      if (!objectStorage) fail('对象存储尚未配置', 503);
      const type = checkUpload(contentType, body);
      if (!isUuidv7(id)) fail('素材不存在', 404);
      const current = await load(id);
      await assertNotFrozen(pool,id,current.objectKey);
      const checksum = createHash('sha256').update(body).digest('hex');
      if (checksum === current.checksum) fail('新文件与当前版本完全相同');
      const occupied = (await pool.query('SELECT id::text AS id,label,file_name AS "fileName" FROM media_assets WHERE checksum=$1 AND id<>$2', [checksum, id])).rows[0];
      if (occupied) fail('相同文件已存在于素材库，请直接引用已有素材', 409, { existingAssetId: occupied.id, existingLabel: occupied.label || occupied.fileName || '' });

      const key = `media/${id}/${uuidv7()}`;
      await objectStorage.put({ key, contentType, body });
      try {
        const head = await objectStorage.head(key);
        if (!head || Number(head.size) !== body.length) throw new Error('素材上传校验失败');
        const result = await tx(async client => {
          const before = (await client.query(`SELECT ${ASSET_COLUMNS} FROM media_assets WHERE id=$1 FOR UPDATE`, [id])).rows[0];
          if (!before) fail('素材不存在', 404);
          await assertNotFrozen(client,id,before.objectKey);
          if (before.checksum === checksum) fail('新文件与当前版本完全相同');
          const last = (await client.query('SELECT version FROM asset_versions WHERE asset_id=$1 ORDER BY version DESC LIMIT 1', [id])).rows[0];
          const version = (last?.version || 0) + 1;
          await client.query('UPDATE asset_versions SET is_current=false WHERE asset_id=$1 AND is_current', [id]);
          const versionRow = (await client.query(
            `INSERT INTO asset_versions(asset_id,version,object_key,checksum,file_name,content_type,size_bytes,is_current,note,created_by)
             VALUES($1,$2,$3,$4,$5,$6,$7,true,$8,$9) RETURNING ${VERSION_COLUMNS}`,
            [id, version, key, checksum, optionalText(fileName, 200) || before.fileName, contentType, body.length, optionalText(note, 200), currentActor()]
          )).rows[0];
          const updated = (await client.query(
            `UPDATE media_assets SET object_key=$2,checksum=$3,file_name=$4,content_type=$5,kind=$6,size_bytes=$7,updated_at=now()
             WHERE id=$1 RETURNING ${ASSET_COLUMNS}`,
            [id, key, checksum, optionalText(fileName, 200) || before.fileName, contentType, type.kind, body.length]
          )).rows[0];
          if (meta && meta.label != null) {
            const label = optionalText(meta.label, 200);
            await client.query('UPDATE media_assets SET label=$2,updated_at=now() WHERE id=$1', [id, label]);
            updated.label = label;
          }
          await audit(client, 'asset.replace', `assets/${id}`, before, updated);
          return { asset: updated, version: versionRow, wasPublic: isPublicAsset(before) };
        });
        if (result.wasPublic || isPublicAsset(result.asset)) result.storefrontRevalidate = await revalidateStorefront(['storefront-products','storefront-layout']);
        delete result.wasPublic;
        return result;
      } catch (error) {
        await objectStorage.remove(key).catch(() => {});
        if (error.code === '23505') {
          const occupied = (await pool.query('SELECT id::text AS id,label,file_name AS "fileName" FROM media_assets WHERE checksum=$1 AND id<>$2', [checksum, id])).rows[0];
          fail('相同文件已存在于素材库，请直接引用已有素材', 409, occupied ? { existingAssetId: occupied.id, existingLabel: occupied.label || occupied.fileName || '' } : undefined);
        }
        throw error;
      }
    },

    async update(id, input = {}) {
      const before = await load(id);
      const label = input.label === undefined ? before.label : optionalText(input.label, 200);
      const category = input.category === undefined ? before.category : oneOf(input.category, CATEGORIES, '素材分类无效');
      const useStructuredFolder = input.usage !== undefined || input.shared !== undefined || (input.folder !== undefined && input.productId !== undefined);
      const vehicleRoot = useStructuredFolder && category === 'product'
        ? (input.productId ? await resolveVehicleFolderRoot(pool, input.productId) : await inferLinkedVehicleRoot(pool, id))
        : '';
      const folder = useStructuredFolder
        ? resolveFolder({ ...input, category }, before.folder, vehicleRoot)
        : (input.folder === undefined ? before.folder : normalizeFolder(input.folder));
      const tags = input.tags === undefined ? before.tags : textList(input.tags);
      const langs = input.langs === undefined ? before.langs : textList(input.langs, { mode: 'lower' });
      const markets = input.markets === undefined ? before.markets : textList(input.markets, { mode: 'upper' });
      const visibility = input.visibility === undefined ? before.visibility : oneOf(input.visibility, VISIBILITIES, '素材可见性无效');
      const status = input.status === undefined ? before.status : oneOf(input.status, STATUSES, '素材状态无效');
      // 转正（公开+已发布）前核对文件真实存在，避免发布成破图；无存储配置时明确报错。
      if (visibility === 'public' && status === 'published' && !isPublicAsset(before)) {
        if (!objectStorage?.head) fail('对象存储尚未配置，无法确认素材文件存在', 503);
        const head = await objectStorage.head(before.objectKey).catch(() => null);
        if (!head || !Number(head.size)) fail('素材文件在对象存储中不存在或为空，不能公开', 409);
      }
      const after = await tx(async client => {
        const locked = (await client.query(`SELECT ${ASSET_COLUMNS} FROM media_assets WHERE id=$1 FOR UPDATE`,[id])).rows[0];
        if(!locked)fail('素材不存在',404);
        if(String(locked.updatedAt)!==String(before.updatedAt))fail('素材已被其他操作更新，请重新载入后再保存',409);
        if(locked.visibility==='public'&&locked.status==='published'&&(visibility!=='public'||status!=='published')){
          await assertNotFrozen(client,id,locked.objectKey);
        }
        const row = (await client.query(
          `UPDATE media_assets SET label=$2,category=$3,folder=$4,tags=$5,langs=$6,markets=$7,visibility=$8,status=$9,updated_at=now()
           WHERE id=$1 RETURNING ${ASSET_COLUMNS}`,
          [id, label, category, folder, tags, langs, markets, visibility, status]
        )).rows[0];
        await audit(client, 'asset.update', `assets/${id}`, before, row);
        return row;
      });
      if (isPublicAsset(before) || isPublicAsset(after)) after.storefrontRevalidate = await revalidateStorefront(['storefront-products','storefront-layout']);
      return after;
    },

    async addLink(id, input = {}) {
      const asset = await load(id);
      const targetType = oneOf(input.targetType, TARGET_TYPES, '关联对象类型无效');
      const targetId = optionalText(input.targetId, 200);
      if (!targetId) fail('请指定关联对象');
      const role = input.role == null ? 'gallery' : oneOf(input.role, LINK_ROLES, '素材用途无效');
      const channel = input.channel == null ? 'product' : oneOf(input.channel, CHANNELS, '关联渠道无效');
      const sortOrder = integer(input.sortOrder, 0, 0, 9999);
      if (!(await targetExists(targetType, targetId))) fail('关联对象不存在', 404);
      try {
        const link = await tx(async client => {
          const link = (await client.query(
            `INSERT INTO asset_links(asset_id,target_type,target_id,role,channel,sort_order,created_by)
             VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING ${LINK_COLUMNS}`,
            [id, targetType, targetId, role, channel, sortOrder, currentActor()]
          )).rows[0];
          await audit(client, 'asset.link.create', `assets/${id}`, null, link);
          return link;
        });
        // 已公开素材改绑定后前台立即刷新，不靠 TTL。
        if (isPublicAsset(asset)) link.storefrontRevalidate = await revalidateStorefront(['storefront-products','storefront-layout']);
        return link;
      } catch (error) {
        if (error.code === '23505') fail('该素材已关联到同一位置', 409);
        throw error;
      }
    },

    async removeLink(linkId) {
      if (!isUuidv7(linkId)) fail('关联记录不存在', 404);
      const result = await tx(async client => {
        const link = (await client.query(`DELETE FROM asset_links WHERE id=$1 RETURNING ${LINK_COLUMNS}`, [linkId])).rows[0];
        if (!link) fail('关联记录不存在', 404);
        const asset = (await client.query(`SELECT ${ASSET_COLUMNS} FROM media_assets WHERE id=$1`, [link.assetId])).rows[0];
        await audit(client, 'asset.link.delete', `asset-links/${linkId}`, link, null);
        return { ok: true, wasPublic: isPublicAsset(asset) };
      });
      if (result.wasPublic) result.storefrontRevalidate = await revalidateStorefront(['storefront-products','storefront-layout']);
      return result;
    },

    async remove(id) {
      const asset = await load(id);
      const links = await enrichLinks((await pool.query(`SELECT ${LINK_COLUMNS} FROM asset_links WHERE asset_id=$1`, [id])).rows);
      const legacy = await findLegacyUsages(pool, asset.id, asset.objectKey);
      if (links.length || legacy.length) {
        const references = [
          ...links.map(link => ({ kind: 'link', targetType: link.targetType, targetId: link.targetId, targetLabel: link.targetLabel, role: link.role, channel: link.channel })),
          ...legacy.map(item => ({ kind: 'legacy', table: item.table, label: item.label, count: item.count })),
        ];
        const places = unique([...links.map(link => link.targetLabel || link.targetId), ...legacy.map(item => item.label)]);
        fail(`该素材正在被${places.join('、')}引用，请先解除引用后再删除`, 409, { references });
      }
      const versions = (await pool.query('SELECT object_key FROM asset_versions WHERE asset_id=$1', [id])).rows;
      await tx(async client => {
        const pinned = (await client.query('SELECT object_key AS key FROM media_assets WHERE id=$1 FOR UPDATE',[id])).rows[0];
        if(!pinned)fail('素材不存在',404);
        if(pinned.key!==asset.objectKey)fail('素材已更新，请刷新后重试',409);
        await assertNotFrozen(client,id,pinned.key);
        await client.query('DELETE FROM media_assets WHERE id=$1', [id]);
        await audit(client, 'asset.delete', `assets/${id}`, asset, null);
      });
      if (objectStorage) {
        for (const key of unique([asset.objectKey, ...versions.map(row => row.object_key)])) {
          await objectStorage.remove(key).catch(() => {});
          await objectStorage.remove(thumbnailKey(key)).catch(() => {});
        }
      }
      return { ok: true, ...(isPublicAsset(asset) ? { storefrontRevalidate: await revalidateStorefront(['storefront-products','storefront-layout']) } : {}) };
    },

    async dealerResources(user){
      const m=await dealerCompany(user);
      const rows=(await pool.query(`SELECT ${dealerAssetFields} FROM media_assets a JOIN dealer_asset_publications p ON p.asset_id=a.id WHERE ${dealerAssetScope} AND ${dealerActorScope} ORDER BY a.updated_at DESC,a.id LIMIT 500`,[m.id,user.id])).rows;
      return {membershipId:m.id,assets:rows};
    },
    async dealerFile(user,id){
      if(!isUuidv7(id))fail('素材不存在',404);
      const m=await dealerCompany(user);
      const asset=(await pool.query(`SELECT a.id,a.object_key AS "objectKey",a.file_name AS "fileName",a.content_type AS "contentType" FROM media_assets a JOIN dealer_asset_publications p ON p.asset_id=a.id WHERE a.id=$3 AND ${dealerAssetScope} AND ${dealerActorScope}`,[m.id,user.id,id])).rows[0];
      if(!asset)fail('素材不存在',404);if(!objectStorage)fail('对象存储尚未配置',503);
      return {asset,object:await objectStorage.get(asset.objectKey)};
    },
    async dealerPublications(){
      return (await pool.query(`SELECT ${dealerAssetFields},a.checksum,a.status,COALESCE(p.enabled AND p.checksum=a.checksum AND a.status='published',false) AS enabled FROM media_assets a LEFT JOIN dealer_asset_publications p ON p.asset_id=a.id WHERE a.category='marketing' ORDER BY a.updated_at DESC LIMIT 500`)).rows;
    },
    async setDealerPublication(id,input){
      if(!isUuidv7(id)||typeof input.enabled!=='boolean'||typeof input.checksum!=='string'||!input.checksum)fail('素材授权资料无效');
      return tx(async c=>{
        const asset=(await c.query('SELECT id,checksum,status,category,content_type FROM media_assets WHERE id=$1 FOR UPDATE',[id])).rows[0];
        if(!asset||asset.category!=='marketing')fail('营销素材不存在',404);
        if(asset.checksum!==input.checksum)fail('素材已更新，请刷新',409);
        if(input.enabled&&(asset.status!=='published'||!CONTENT_TYPES[asset.content_type]))fail('仅允许已发布的营销素材',409);
        const before=(await c.query('SELECT checksum,enabled FROM dealer_asset_publications WHERE asset_id=$1',[id])).rows[0]||null;
        const after=(await c.query('INSERT INTO dealer_asset_publications(asset_id,checksum,enabled,published_by) VALUES($1,$2,$3,$4) ON CONFLICT(asset_id) DO UPDATE SET checksum=EXCLUDED.checksum,enabled=EXCLUDED.enabled,published_by=EXCLUDED.published_by,updated_at=now() RETURNING enabled,checksum',[id,asset.checksum,input.enabled,currentActor()])).rows[0];
        await audit(c,'dealer.asset.publish','dealer-assets/'+id,before,after);return after;
      });
    },
    async dealerNotices(user){
      const m=await dealerCompany(user);
      const notices=(await pool.query(`SELECT n.id,n.kind,n.translations,n.created_at AS "createdAt",r.read_at AS "readAt" FROM dealer_notices n
        LEFT JOIN dealer_notice_reads r ON r.notice_id=n.id AND r.dealer_user_uuid=(SELECT entity_uuid FROM app_users WHERE id=$2)
        WHERE n.enabled AND (n.company_id IS NULL OR n.company_id=$3) AND ${dealerActorScope}
        ORDER BY n.created_at DESC LIMIT 100`,[m.id,user.id,m.companyId])).rows;
      const unreadCount=Number((await pool.query(`SELECT count(*)::int AS n FROM dealer_notices n
        LEFT JOIN dealer_notice_reads r ON r.notice_id=n.id AND r.dealer_user_uuid=(SELECT entity_uuid FROM app_users WHERE id=$2)
        WHERE n.enabled AND (n.company_id IS NULL OR n.company_id=$3) AND r.notice_id IS NULL AND ${dealerActorScope}`,[m.id,user.id,m.companyId])).rows[0].n);
      return {membershipId:m.id,notices,unreadCount};
    },
    async markDealerNoticeRead(user,id){
      if(!isUuidv7(id))fail('公告不存在',404);
      const m=await dealerCompany(user);
      const row=(await pool.query(`INSERT INTO dealer_notice_reads(notice_id,dealer_user_uuid,company_id)
        SELECT n.id,u.entity_uuid,$1 FROM dealer_notices n JOIN app_users u ON u.id=$2
        WHERE n.id=$3 AND n.enabled AND (n.company_id IS NULL OR n.company_id=$4) AND ${dealerActorScope}
        ON CONFLICT(notice_id,dealer_user_uuid) DO UPDATE SET read_at=COALESCE(dealer_notice_reads.read_at,now())
        RETURNING notice_id AS id,read_at AS "readAt"`,[m.id,user.id,id,m.companyId])).rows[0];
      if(!row)fail('公告不存在',404);return row;
    },
    async dealerNotifications(user){
      const m=await dealerCompany(user),uid=m.dealerUserUuid;
      const scope=`n.dealer_user_uuid=$1 AND o.created_at >= $2 AND EXISTS(SELECT 1 FROM dealer_company_memberships m WHERE m.id=$3 AND m.dealer_user_uuid=$1 AND m.ended_at IS NULL)`;
      const items=(await pool.query(`SELECT n.id,n.order_id AS "orderId",n.return_id AS "returnId",n.event_type AS "eventType",n.previous_status AS "previousStatus",n.current_status AS "currentStatus",n.created_at AS "createdAt",n.read_at AS "readAt"
        FROM dealer_notifications n JOIN dealer_orders o ON o.id=n.order_id AND o.dealer_user_uuid=n.dealer_user_uuid
        WHERE ${scope} ORDER BY n.created_at DESC,n.id DESC LIMIT 100`,[uid,m.startedAt,m.id])).rows;
      const unreadCount=Number((await pool.query(`SELECT count(*)::int AS n FROM dealer_notifications n JOIN dealer_orders o ON o.id=n.order_id AND o.dealer_user_uuid=n.dealer_user_uuid WHERE ${scope} AND n.read_at IS NULL`,[uid,m.startedAt,m.id])).rows[0].n);
      return {items,unreadCount};
    },
    async markDealerNotificationRead(user,id){
      if(!isUuidv7(id))fail('通知不存在',404);
      const m=await dealerCompany(user),uid=m.dealerUserUuid;
      const row=(await pool.query(`UPDATE dealer_notifications n SET read_at=COALESCE(n.read_at,now())
        FROM dealer_orders o WHERE n.id=$1 AND n.dealer_user_uuid=$2 AND o.id=n.order_id AND o.dealer_user_uuid=n.dealer_user_uuid AND o.created_at >= $3
          AND EXISTS(SELECT 1 FROM dealer_company_memberships m WHERE m.id=$4 AND m.dealer_user_uuid=$2 AND m.ended_at IS NULL)
        RETURNING n.id,n.read_at AS "readAt"`,[id,uid,m.startedAt,m.id])).rows[0];
      if(!row)fail('通知不存在',404);return row;
    },
    async adminDealerNotices(){return (await pool.query('SELECT n.id,n.kind,n.translations,n.enabled,n.company_id AS "companyId",c.name AS "companyName",n.created_at AS "createdAt" FROM dealer_notices n LEFT JOIN dealer_companies c ON c.id=n.company_id ORDER BY n.created_at DESC LIMIT 200')).rows;},
    async createDealerNotice(input){
      const kind=input.kind,companyId=input.companyId||null,translations={};
      if(!['policy','price','product','promotion'].includes(kind)||companyId&&!isUuidv7(companyId))fail('公告资料无效');
      for(const lang of ['zh','de','en']){
        const v=input.translations?.[lang];
        if(typeof v?.title!=='string'||!v.title.trim()||v.title.length>160||typeof v?.body!=='string'||!v.body.trim()||v.body.length>6000)fail('请填写完整的中英德三语公告');
        translations[lang]={title:v.title.trim(),body:v.body.trim()};
      }
      return tx(async c=>{
        if(companyId&&!(await c.query('SELECT 1 FROM dealer_companies WHERE id=$1 FOR SHARE',[companyId])).rowCount)fail('企业不存在',404);
        const id=uuidv7();await c.query('INSERT INTO dealer_notices(id,company_id,kind,translations,created_by) VALUES($1,$2,$3,$4,$5)',[id,companyId,kind,JSON.stringify(translations),currentActor()]);
        await audit(c,'dealer.notice.publish','dealer-notices/'+id,null,{id,companyId,kind});return {id};
      });
    },
    async withdrawDealerNotice(id){
      if(!isUuidv7(id))fail('公告不存在',404);
      return tx(async c=>{const before=(await c.query('SELECT enabled FROM dealer_notices WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!before)fail('公告不存在',404);await c.query('UPDATE dealer_notices SET enabled=false WHERE id=$1',[id]);await audit(c,'dealer.notice.withdraw','dealer-notices/'+id,before,{enabled:false});return {id};});
    },
    async file(id, version) {
      const asset = await load(id);
      let objectKey = asset.objectKey, contentType = asset.contentType, fileName = asset.fileName;
      if (version != null) {
        const row = (await pool.query(`SELECT object_key,content_type,file_name FROM asset_versions WHERE asset_id=$1 AND version=$2`, [id, version])).rows[0];
        if (!row) fail('素材版本不存在', 404);
        objectKey = row.object_key; contentType = row.content_type; fileName = row.file_name;
      }
      if (!objectStorage) fail('对象存储尚未配置', 503);
      return { asset: { ...asset, contentType, fileName }, object: await objectStorage.get(objectKey), objectKey };
    },

    // 批量下载：先检查全部素材，再按实际读取字节限制内存，不返回不完整的 ZIP。
    async zip(ids) {
      if (!objectStorage) fail('对象存储尚未配置', 503);
      if (!Array.isArray(ids) || !ids.length) fail('请先选择要下载的素材');
      if (ids.length > MAX_ZIP_FILES) fail(`一次最多打包 ${MAX_ZIP_FILES} 个素材，请分批下载`);
      if (ids.some(id => typeof id !== 'string' || !isUuidv7(id))) fail('素材编号无效');
      const list = unique(ids);
      const assets = [];
      let expected = 0;
      for (const id of list) {
        const asset = await load(id);
        const bytes = Number(asset.sizeBytes);
        if (!Number.isSafeInteger(bytes) || bytes < 0) fail('素材大小记录无效', 409);
        expected += bytes;
        if (expected > MAX_ZIP_BYTES) fail('所选素材总体积过大，请分批下载', 413);
        assets.push(asset);
      }
      const entries = [];
      let total = 0;
      for (const asset of assets) {
        const object = await objectStorage.get(asset.objectKey);
        if (Number(object.ContentLength) > MAX_ZIP_BYTES - total) {
          object.Body?.destroy?.();
          fail('所选素材总体积过大，请分批下载', 413);
        }
        const data = await readZipBody(object.Body, MAX_ZIP_BYTES - total);
        if (data.length !== Number(asset.sizeBytes)) fail('素材大小已变化，请重新加载后下载', 409);
        total += data.length;
        entries.push({
          name: downloadName(asset.fileName || asset.label || asset.id, asset.contentType),
          data,
          mtime: asset.updatedAt ? new Date(asset.updatedAt) : new Date(),
        });
      }
      return { buffer: buildZip(entries), count: entries.length, bytes: total };
    },

    async thumbnail(id, checksum) {
      const asset = await load(id);
      if (asset.kind !== 'image' || !['image/jpeg','image/png','image/webp','image/avif'].includes(asset.contentType)) fail('该素材不支持缩略图', 415);
      if (checksum !== asset.checksum) fail('素材已更新，请重新加载', 409);
      if (!objectStorage) fail('对象存储尚未配置', 503);
      const key = thumbnailKey(asset.objectKey);
      if (!await objectStorage.head(key)) {
        const original = await objectStorage.get(asset.objectKey);
        const source = Buffer.from(await original.Body.transformToByteArray());
        const body = await makeThumbnail(source);
        await objectStorage.put({ key, contentType: 'image/webp', body });
        return { asset, body };
      }
      const object = await objectStorage.get(key);
      return { asset, body: Buffer.from(await object.Body.transformToByteArray()) };
    },

    async publicHomeFile(id, range) {
      if (!isUuidv7(id)) fail('素材不存在', 404);
      const asset = (await pool.query(`SELECT object_key AS key,content_type AS "contentType" FROM media_assets
        WHERE id=$1 AND category IN ('page','brand') AND folder='首页装修' AND visibility='public' AND status='published'
          AND content_type IN ('image/jpeg','image/png','image/webp','image/avif','image/svg+xml','video/mp4','video/webm')`, [id])).rows[0];
      if (!asset) fail('素材不存在', 404);
      if (!objectStorage) fail('对象存储尚未配置', 503);
      return { asset, object: await objectStorage.get(asset.key, range) };
    },

    // 新版首页/产品页车型图：素材已 public/published，但未挂已发布 listing
    // 设计引用，cms-media/home-media/sku-media 都会 404。只放行
    // public+published 图片，按素材 id 同源取图。
    async publicModelFile(id, range) {
      if (!isUuidv7(id)) fail('素材不存在', 404);
      const asset = (await pool.query(`SELECT object_key AS key,content_type AS "contentType" FROM media_assets
        WHERE id=$1 AND visibility='public' AND status='published'
          AND content_type IN ('image/jpeg','image/png','image/webp','image/avif')`, [id])).rows[0];
      if (!asset) fail('素材不存在', 404);
      if (!objectStorage) fail('对象存储尚未配置', 503);
      return { asset, object: await objectStorage.get(asset.key, range) };
    },
    async publicSkuFile(id, range) {
      if (!isUuidv7(id)) fail('素材不存在',404);
      const asset=(await pool.query("SELECT ma.object_key AS key,ma.content_type AS \"contentType\" FROM media_assets ma WHERE ma.id=$1 AND ma.visibility='public' AND ma.status='published' AND ma.content_type IN ('image/jpeg','image/png','image/webp','image/avif') AND EXISTS (SELECT 1 FROM asset_links al JOIN skus sku ON sku.code=al.target_id JOIN storefront_listing_skus ls ON ls.sku_uuid=sku.entity_uuid JOIN storefront_listings l ON l.id=ls.listing_id AND l.channel='website' AND l.published IS NOT NULL JOIN products p ON p.entity_uuid=l.product_uuid AND p.status='启用' WHERE al.asset_id=ma.id AND al.target_type='sku' AND al.channel IN ('product','storefront') AND al.role IN ('hero','gallery'))",[id])).rows[0];
      if(!asset)fail('素材不存在',404);
      if(!objectStorage)fail('对象存储尚未配置',503);
      return {asset,object:await objectStorage.get(asset.key,range)};
    },
    async publicCmsFile(id, range) {
      if (!isUuidv7(id)) fail('素材不存在', 404);
      const asset = (await pool.query(`SELECT ma.object_key AS key,ma.content_type AS "contentType" FROM media_assets ma
        WHERE ma.id=$1 AND (
          (ma.visibility='public' AND ma.status='published' AND ma.content_type='application/pdf' AND EXISTS (
            SELECT 1 FROM asset_links al JOIN products product ON al.target_type='product' AND (al.target_id=product.id::text OR al.target_id=product.entity_uuid::text)
            JOIN storefront_listings l ON l.product_uuid=product.entity_uuid AND l.channel='website' AND l.published IS NOT NULL
            WHERE al.asset_id=ma.id AND product.kind='vehicle' AND product.status='启用' AND product.deleted_at IS NULL AND al.role IN ('certificate','drawing','detail','package')
          )) OR
          (ma.visibility='public' AND ma.status='published' AND ma.content_type IN ('image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm') AND EXISTS (
            SELECT 1 FROM storefront_listings l JOIN products product ON product.entity_uuid=l.product_uuid
            CROSS JOIN LATERAL jsonb_each(COALESCE(l.published->'languages','{}'::jsonb)) loc
            WHERE l.channel='website' AND l.published IS NOT NULL AND product.status='启用' AND product.deleted_at IS NULL AND (
              (ma.content_type IN ('image/jpeg','image/png','image/webp','image/avif') AND (loc.value->'design'->'visual'->>'imageId'=ma.id::text OR loc.value->'design'->'visual'->>'backgroundImageId'=ma.id::text OR EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(loc.value->'detailBlocks','[]'::jsonb)) b WHERE b->>'imageId'=ma.id::text OR b->>'backgroundImageId'=ma.id::text)))
              OR (ma.content_type IN ('video/mp4','video/webm') AND (loc.value->'design'->'visual'->>'videoId'=ma.id::text OR EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(loc.value->'detailBlocks','[]'::jsonb)) b WHERE b->>'videoId'=ma.id::text)))
            )
          )) OR
          (ma.content_type IN ('image/jpeg','image/png','image/webp','image/avif','image/svg+xml') AND EXISTS (
            SELECT 1 FROM site_pages p,jsonb_array_elements(p.published->'blocks') b
            WHERE p.status='active' AND p.published IS NOT NULL AND b->'props'->>'imageId'=ma.id::text
          )) OR
          (ma.category='page' AND ma.content_type IN ('video/mp4','video/webm') AND EXISTS (
            SELECT 1 FROM site_pages p,jsonb_array_elements(p.published->'blocks') b
            WHERE p.status='active' AND p.published IS NOT NULL AND b->'props'->>'videoId'=ma.id::text
          ))
        )`, [id])).rows[0];
      if (!asset) fail('素材不存在', 404);
      if (!objectStorage) fail('对象存储尚未配置', 503);
      return { asset, object: await objectStorage.get(asset.key, range) };
    },

    close: () => pool.end(),
  };

  // 相同文件重复上传时只复用已有素材，并把新的标签与整车目录合并进去。
  async function mergeReused(existing, { label, folder, tags, langs, markets }) {
    const existingIsLegacyGeneric = !existing.folder || existing.folder === '原始素材' || existing.folder.startsWith('原始素材/');
    const nextFolder = existingIsLegacyGeneric && folder && !String(folder).startsWith('原始素材/')
      ? folder
      : (existing.folder || (String(folder || '').startsWith('原始素材/') ? '' : (folder || '')));
    const merged = {
      label: existing.label || label,
      folder: nextFolder,
      tags: unique([...(existing.tags || []), ...tags]),
      langs: unique([...(existing.langs || []), ...langs]),
      markets: unique([...(existing.markets || []), ...markets]),
    };
    const changed = merged.label !== existing.label
      || merged.folder !== existing.folder
      || merged.tags.length !== existing.tags.length
      || merged.langs.length !== existing.langs.length
      || merged.markets.length !== existing.markets.length;
    if (!changed) return existing;
    return tx(async client => {
      const row = (await client.query(
        `UPDATE media_assets SET label=$2,folder=$3,tags=$4,langs=$5,markets=$6,updated_at=now() WHERE id=$1 RETURNING ${ASSET_COLUMNS}`,
        [existing.id, merged.label, merged.folder, merged.tags, merged.langs, merged.markets]
      )).rows[0];
      await audit(client, 'asset.update', `assets/${existing.id}`, existing, row);
      return row;
    });
  }
}

// 公开素材 Range 支持：视频拖进度只取需要的字节段，不再整段重下。
// 只透传语法合法的单段 Range（bytes=start-end / start- / -suffix）；
// 多段或非法 Range 按 RFC 忽略、返回完整 200。带 If-Range 时不透传
// （无法校验版本一致性时返回完整内容更安全）。对象存储对越界范围
// 返回 InvalidRange，映射为 416。
function publicRangeHeader(req) {
  if (req.headers['if-range']) return undefined;
  const value = String(req.headers.range || '').trim();
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return undefined;
  if (match[1] && match[2] && Number(match[2]) < Number(match[1])) return undefined;
  return value;
}
function sendPublicObject(req, reply, result, csp) {
  const object = result.object || {};
  // 素材可同 id 替换（replace），不能 immutable；1 天强缓存 + 7 天 SWR，
  // 过期后带 ETag 条件请求，未变更只回 304 不再整段重下（视频尤其）。
  const etag = object.ETag ? String(object.ETag) : '';
  reply.header('X-Content-Type-Options', 'nosniff')
    .header('Content-Security-Policy', csp)
    .header('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
    .header('Accept-Ranges', 'bytes');
  if (etag) reply.header('ETag', etag);
  const ifNoneMatch = String(req?.headers?.['if-none-match'] || '').trim();
  if (etag && ifNoneMatch && !object.ContentRange
    && ifNoneMatch.split(',').map(value => value.trim().replace(/^W\//, '')).includes(etag.replace(/^W\//, ''))) {
    return reply.code(304).send();
  }
  if (object.ContentRange) reply.code(206).header('Content-Range', object.ContentRange);
  if (Number.isFinite(Number(object.ContentLength))) reply.header('Content-Length', String(object.ContentLength));
  return reply.type(result.asset.contentType).send(object.Body);
}
function publicObjectError(reply, error, logCode) {
  if (error && (error.name === 'InvalidRange' || error.Code === 'InvalidRange' || error.$metadata?.httpStatusCode === 416)) {
    return reply.code(416).header('Content-Range', 'bytes */*').send({ error: '请求范围无效' });
  }
  if (logCode && !error.statusCode) console.error(JSON.stringify({ code: logCode, name: error.name, errorCode: error.code, httpStatus: error.$metadata?.httpStatusCode }));
  return reply.code(error.statusCode || 502).send({ error: error.statusCode ? error.message : '素材读取失败' });
}

function registerAssetLibraryRoutes(app, store) {
  const acquireZip = createZipGate();
  app.get('/api/public/home-media/:id', {config:{publicCatalog:true}}, async (req, reply) => {
    if (!store) return reply.code(503).send({error:'素材库服务暂不可用'});
    try {
      const result = await store.publicHomeFile(req.params.id, publicRangeHeader(req));
      return sendPublicObject(req, reply, result, "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    } catch (error) { return publicObjectError(reply, error, 'HOME_MEDIA_READ_FAILED'); }
  });
  app.get('/api/public/model-media/:id', {config:{publicCatalog:true}}, async (req, reply) => {
    if (!store) return reply.code(503).send({error:'素材库服务暂不可用'});
    try {
      const result = await store.publicModelFile(req.params.id, publicRangeHeader(req));
      return sendPublicObject(req, reply, result, "default-src 'none'; sandbox");
    } catch (error) { return publicObjectError(reply, error); }
  });
  app.get('/api/public/sku-media/:id', {config:{publicCatalog:true}}, async (req,reply)=>{
    if(!store)return reply.code(503).send({error:'素材库服务暂不可用'});
    try{const result=await store.publicSkuFile(req.params.id,publicRangeHeader(req));return sendPublicObject(req,reply,result,"default-src 'none'; sandbox")}
    catch(error){return publicObjectError(reply,error)}
  });
  app.get('/api/public/cms-media/:id', {config:{publicCatalog:true}}, async (req, reply) => {
    if (!store) return reply.code(503).send({error:'素材库服务暂不可用'});
    try {
      const result = await store.publicCmsFile(req.params.id, publicRangeHeader(req));
      return sendPublicObject(req, reply, result, "default-src 'none'; sandbox");
    } catch (error) { return publicObjectError(reply, error); }
  });
  function route(method, url, handler) {
    app.route({
      method, url,
      handler: async (req, reply) => {
        if (!store) return reply.code(503).send({ error: '素材库服务暂不可用' });
        try { return await handler(req, reply); }
        catch (error) {
          if (!error.statusCode) console.error(JSON.stringify({ level: 'error', code: 'ASSET_API_ERROR', method, url, message: String(error.message || '').slice(0, 300) }));
          return reply.code(error.statusCode || 500).send({ error: error.statusCode ? error.message : '素材库操作失败', ...(error.details || {}) });
        }
      },
    });
  }
  const dealerRoute=(method,url,handler)=>app.route({method,url,config:{portalRoles:['dealer']},handler:async(req,reply)=>{
    if(req.user?.role!=='dealer')return reply.code(403).send({error:'仅经销商可访问'});
    if(!store)return reply.code(503).send({error:'素材库服务暂不可用'});
    reply.header('Cache-Control','no-store');
    try{return await handler(req,reply)}catch(e){return reply.code(e.statusCode||502).send({error:e.statusCode?e.message:'经销商资源暂不可用'})}
  }});
  dealerRoute('GET','/api/portal/dealer/center/resources',req=>store.dealerResources(req.user));
  dealerRoute('GET','/api/portal/dealer/center/resources/:id/file',async(req,reply)=>{
    const r=await store.dealerFile(req.user,req.params.id);
    return reply.header('X-Content-Type-Options','nosniff').header('Content-Security-Policy',"default-src 'none'; sandbox").header('Content-Disposition',contentDisposition('attachment',r.asset.fileName||r.asset.id,r.asset.contentType)).type(r.asset.contentType).send(r.object.Body);
  });
  dealerRoute('GET','/api/portal/dealer/center/notices',req=>store.dealerNotices(req.user));
  dealerRoute('POST','/api/portal/dealer/center/notices/:id/read',req=>store.markDealerNoticeRead(req.user,req.params.id));
  dealerRoute('GET','/api/portal/dealer/center/notifications',req=>store.dealerNotifications(req.user));
  dealerRoute('POST','/api/portal/dealer/center/notifications/:id/read',req=>store.markDealerNotificationRead(req.user,req.params.id));
  const adminOnly=req=>{if(req.user?.role!=='admin')fail('仅管理员可管理经销商资源',403)};
  route('GET','/api/portal-management/dealer-resources',req=>{adminOnly(req);return store.dealerPublications()});
  route('POST','/api/portal-management/dealer-resources/:id',req=>{adminOnly(req);return store.setDealerPublication(req.params.id,req.body||{})});
  route('GET','/api/portal-management/dealer-notices',req=>{adminOnly(req);return store.adminDealerNotices()});
  route('POST','/api/portal-management/dealer-notices',req=>{adminOnly(req);return store.createDealerNotice(req.body||{})});
  route('POST','/api/portal-management/dealer-notices/:id/withdraw',req=>{adminOnly(req);return store.withdrawDealerNotice(req.params.id)});
  route('GET', '/api/assets', req => store.list(req.query || {}));
  route('GET', '/api/assets/folders', req => store.folders(req.query || {}));
  route('GET', '/api/assets/product-index', () => store.productIndex());
  route('POST', '/api/assets/sync-vehicle-folders', req => { adminOnly(req); return store.syncVehicleFolders(); });
  route('GET', '/api/assets/:id', req => store.detail(req.params.id));
  route('GET', '/api/assets/:id/file', async (req, reply) => {
    const version = req.query.version == null ? null : integer(req.query.version, 0, 1, 100000);
    const result = await store.file(req.params.id, version);
    reply.header('X-Content-Type-Options', 'nosniff').header('Cache-Control', 'private, max-age=86400');
    if (req.query.download === '1') reply.header('Content-Disposition', contentDisposition('attachment', result.asset.fileName || result.asset.id, result.asset.contentType));
    return reply.type(result.asset.contentType).send(result.object.Body);
  });
  // 批量下载：前端勾选后 POST {ids:[...]}，返回一个 zip。
  // 用 POST 而不是 GET，是因为选几十个 id 拼进 query 会超长。
  route('POST', '/api/assets/download-zip', async (req, reply) => {
    // 全局 access-policy 已限制内部 POST 为管理员，此处再做显式防御。
    if (req.user?.role !== 'admin') fail('没有访问权限', 403);
    const prepared = acquireZip(reply.raw);
    try {
      const result = await store.zip((req.body || {}).ids);
      const now = new Date();
      const pad = value => String(value).padStart(2, '0');
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
      reply.header('X-Content-Type-Options', 'nosniff').header('Cache-Control', 'no-store');
      reply.header('Content-Disposition', contentDisposition('attachment', `alsvid-素材-${stamp}.zip`, 'application/zip'));
      return reply.type('application/zip').send(result.buffer);
    } finally { prepared(); }
  });
  route('GET', '/api/assets/:id/thumbnail', async (req, reply) => {
    const result = await store.thumbnail(req.params.id, String(req.query.checksum || ''));
    reply.header('X-Content-Type-Options', 'nosniff').header('Cache-Control', 'private, max-age=2592000, immutable');
    return reply.type('image/webp').send(result.body);
  });
  route('POST', '/api/assets/upload', async (req, reply) => {
    const contentType = String(req.headers['content-type'] || '').split(';')[0].trim();
    const result = await store.upload({ contentType, fileName: headerText(req.headers['x-file-name'], 200), meta: metaOf(req), body: req.body });
    return reply.code(result.reused ? 200 : 201).send({ ...result.asset, reused: result.reused });
  });
  route('POST', '/api/assets/:id/links', (req, reply) => store.addLink(req.params.id, req.body || {}).then(link => reply.code(201).send(link)));
  route('DELETE', '/api/assets/links/:linkId', req => store.removeLink(req.params.linkId));
  route('POST', '/api/assets/:id/replace', req => store.replace(req.params.id, {
    contentType: String(req.headers['content-type'] || '').split(';')[0].trim(),
    fileName: headerText(req.headers['x-file-name'], 200),
    note: headerText(req.headers['x-note'], 200),
    meta: metaOf(req),
    body: req.body,
  }));
  route('PATCH', '/api/assets/:id', (req, reply) => store.update(req.params.id, req.body || {}).then(row => reply.send(row)));
  route('DELETE', '/api/assets/:id', req => store.remove(req.params.id));
}

module.exports = {
  createAssetLibraryStore,
  registerAssetLibraryRoutes,
  publicRangeHeader,
  deriveVehicleFolderCandidate: deriveVehicleShortName,
  buildVehicleFolderMap,
};
