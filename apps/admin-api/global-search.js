'use strict';

// 全局搜索到 SKU 级：产品命中时带回命中的具体 SKU（编码/颜色/配置/法规/停用状态），
// 而不是只回产品名。纯函数，输入为产品列表 + 字段字典 + 颜色字典，便于单测。
//
// 匹配收窄（复测异常：任意子串命中导致结果过宽，如搜 EU/55/字段名返回全表）：
// - 短代码（配置/地区/颜色代码/产品类型）只做精确匹配，不做子串；
// - 纯数字查询按数值 token 精确匹配（55 不命中 550/155）；
// - 名称/型号按 token 前缀匹配（A1 命中 A1、A1 Ultra，不命中 XA1）；
// - 字段名/代码本身不再单独命中产品（否则搜「最大扭矩」返回所有填了该字段的产品），
//   只匹配字段值；SKU 可搜索属性同理；
// - SKU 编码子串搜索至少 3 个字符，1–2 字符只做精确/前缀；
// - 中文等非 ASCII 文本保留子串匹配（颜色名、产品名）。
const norm = v => String(v ?? '').trim().toLowerCase();
const isAscii = s => /^[\x00-\x7f]+$/.test(s);
const tokensOf = v => norm(v).split(/[^a-z0-9]+/).filter(Boolean);

// 名称类：ASCII 按 token 前缀，中文按子串。
function nameHit(q, ...vals) {
  return vals.filter(Boolean).some(v => {
    const s = norm(v);
    if (!s) return false;
    if (!isAscii(q)) return s.includes(q);
    return s === q || tokensOf(s).some(t => t.startsWith(q));
  });
}
// 代码类：精确匹配（大小写不敏感）。
const codeHit = (q, ...vals) => vals.filter(Boolean).some(v => norm(v) === q);
// 文本值：纯数字按 token 精确，ASCII 至少 3 字符才子串，中文子串。
function valueHit(q, ...vals) {
  return vals.filter(v => v !== null && v !== undefined && v !== '').some(v => {
    const s = norm(v);
    if (/^\d+(\.\d+)?$/.test(q)) return tokensOf(s).includes(q) || s === q;
    if (!isAscii(q)) return s.includes(q);
    return q.length >= 3 && s.includes(q);
  });
}
// SKU 编码：精确 > 前缀 >（≥3 字符）子串。
function skuHit(q, sku) {
  const s = norm(sku);
  if (!s) return false;
  if (s === q || s.startsWith(q)) return true;
  return q.length >= 3 && s.includes(q);
}

function searchProducts(products, fields, colors, rawQuery) {
  const q = norm(rawQuery);
  if (!q) return [];
  const fieldByCode = new Map((fields || []).map(field => [field.code, field]));
  const colorByCode = new Map((colors || []).map(color => [color.code, color]));

  const results = [];
  for (const product of products || []) {
    const nameMatched = nameHit(q, product.name, product.shortName, product.displayName,
      product.specs?._shortName, product.model);
    const productHit = nameMatched
      || codeHit(q, product.productType)
      || Object.entries(product.specs || {}).some(([code, value]) => {
        if (code.startsWith('_')) return false;
        if (!fieldByCode.has(code) && fields?.length) return false;
        return valueHit(q, value);
      })
      || (product.fitments || []).some(fit => nameHit(q, fit.vehicleModel));

    const matchedSkus = [];
    for (const sku of product.skus || []) {
      const color = colorByCode.get(sku.color);
      const exact = norm(sku.sku) === q;
      const hit = exact || skuHit(q, sku.sku)
        || codeHit(q, sku.spec, sku.region, sku.color)
        || nameHit(q, sku.colorName, color?.zh, color?.en, color?.de)
        || codeHit(q, color?.ral)
        || (q.length >= 4 && norm(sku.ean13).startsWith(q))
        || Object.entries(sku.attributes || {}).some(([code, value]) => {
          const field = fieldByCode.get(code);
          return Boolean(field?.searchable) && valueHit(q, value);
        });
      if (!hit) continue;
      matchedSkus.push({
        sku: sku.sku,
        spec: sku.spec || '',
        color: sku.color || '',
        colorName: sku.colorName || color?.zh || '',
        region: sku.region || '',
        disabled: Boolean(sku.disabled),
        exact,
      });
    }
    if (!productHit && !matchedSkus.length) continue;
    matchedSkus.sort((a, b) => Number(b.exact) - Number(a.exact)
      || Number(a.disabled) - Number(b.disabled)
      || String(a.sku).localeCompare(String(b.sku)));
    results.push({
      id: product.id,
      kind: product.kind,
      name: product.name,
      shortName: product.shortName || '',
      displayName: product.displayName || product.name,
      model: product.model,
      productType: product.productType,
      status: product.status,
      skuCount: product.skuCount,
      disabledSkuCount: product.disabledSkuCount || 0,
      matchedSkus: matchedSkus.slice(0, 8),
      matchedSkuCount: matchedSkus.length,
      exactSku: matchedSkus.some(sku => sku.exact),
      nameMatched,
    });
  }
  results.sort((a, b) => Number(b.exactSku) - Number(a.exactSku)
    || Number(b.nameMatched) - Number(a.nameMatched)
    || b.matchedSkuCount - a.matchedSkuCount
    || String(a.name).localeCompare(String(b.name)));
  return results.slice(0, 30);
}

module.exports = { searchProducts };
