'use strict';

// 整车「车型简写」(shortName) 唯一规范模块。
// 存储位置：products.specs._shortName（与 _seoProductId 同构，无需数据库 DDL 变更），
// 对外在 API 与所有 admin 后台界面统一优先使用简写（如 A1 / A1 Ultra / L1 / L1 PRO）。

const MAX_SHORT_NAME_LENGTH = 32;
const bad = message => Object.assign(new Error(message), { statusCode: 400 });

function sanitizeShortNameSegment(value) {
  return String(value ?? '')
    .replace(/[\\/\u0000-\u001f\u007f]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

function normalizeProductShortName(value) {
  if (value == null) return '';
  return String(value).replace(/\s+/g, ' ').trim();
}

function assertProductShortName(value) {
  const shortName = normalizeProductShortName(value);
  if (!shortName) return '';
  if (shortName.length > MAX_SHORT_NAME_LENGTH) {
    throw bad(`车型简写不能超过 ${MAX_SHORT_NAME_LENGTH} 个字符`);
  }
  if (/[\\/\u0000-\u001f\u007f]/.test(shortName)) {
    throw bad('车型简写不能包含斜杠或控制字符');
  }
  return shortName;
}

function explicitShortName(product) {
  if (product?.kind && product.kind !== 'vehicle') return '';
  const raw = product?.shortName !== undefined && product?.shortName !== null && String(product.shortName).trim() !== ''
    ? product.shortName
    : product?.specs?._shortName;
  return normalizeProductShortName(raw);
}

// 兼容未手工录入 _shortName 的存量整车：按产品真实 name/model 收敛紧凑车型简写（不写死任何具体车型）。
function deriveVehicleShortName(product) {
  const explicit = explicitShortName(product);
  if (explicit) return explicit;
  const kind = product?.kind;
  const rawName = String(product?.name || product?.productName || product?.product_name || '').trim();
  const model = sanitizeShortNameSegment(product?.model || '');
  if (kind && kind !== 'vehicle') {
    return rawName || model || '';
  }
  let name = sanitizeShortNameSegment(rawName);
  if (!name) return model || sanitizeShortNameSegment(String(product?.id || '').slice(0, 12)) || '';
  name = name.replace(/^ALSVID\s+/i, '').trim();
  const stripped = name
    .replace(/\s+\d+(?:\.\d+)?\s*(?:寸|英寸|W\b|V\b|Ah\b).*$/i, '')
    .replace(/[\u4e00-\u9fff（(].*$/u, '')
    .replace(/\b(?:e-?bike|ebike)\b/gi, '')
    .replace(/[-_]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped && /^[A-Za-z0-9]/.test(stripped) && stripped.length <= MAX_SHORT_NAME_LENGTH) {
    return sanitizeShortNameSegment(stripped);
  }
  return model || sanitizeShortNameSegment(name).slice(0, MAX_SHORT_NAME_LENGTH);
}

function productDisplayName(product) {
  if (!product) return '';
  if (product.kind && product.kind !== 'vehicle') {
    return String(product.name || product.productName || product.product_name || product.model || '').trim();
  }
  const explicit = explicitShortName(product);
  if (explicit) return explicit;
  return deriveVehicleShortName(product) || String(product.name || product.model || product.id || '').trim();
}

function withProductShortName(row) {
  if (!row || typeof row !== 'object') return row;
  const shortName = explicitShortName(row);
  const displayName = productDisplayName(row);
  return { ...row, shortName, displayName };
}

async function assertVehicleShortNameUnique(client, shortName, productId) {
  if (!shortName) return;
  const row = (await client.query(
    `SELECT id, name, specs
     FROM products
     WHERE kind='vehicle'
       AND deleted_at IS NULL
       AND lower(btrim(COALESCE(specs->>'_shortName','')))=lower($1)
       AND id<>$2
     LIMIT 1`,
    [shortName, String(productId || '')]
  )).rows[0];
  if (row) {
    throw bad(`车型简写「${shortName}」已被整车「${productDisplayName({ kind: 'vehicle', ...row })}」占用`);
  }
}

const PRODUCT_SHORT_NAME_SQL = (alias = 'p') => `NULLIF(btrim(COALESCE(${alias}.specs->>'_shortName','')),'')`;
const PRODUCT_DISPLAY_NAME_SQL = (alias = 'p') => `COALESCE(NULLIF(btrim(${alias}.specs->>'_shortName'),''), ${alias}.name)`;

module.exports = {
  MAX_SHORT_NAME_LENGTH,
  sanitizeShortNameSegment,
  normalizeProductShortName,
  assertProductShortName,
  explicitShortName,
  deriveVehicleShortName,
  productDisplayName,
  withProductShortName,
  assertVehicleShortNameUnique,
  PRODUCT_SHORT_NAME_SQL,
  PRODUCT_DISPLAY_NAME_SQL,
};
