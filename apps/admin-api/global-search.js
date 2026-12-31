'use strict';

// 全局搜索到 SKU 级：产品命中时带回命中的具体 SKU（编码/颜色/配置/法规/停用状态），
// 而不是只回产品名。纯函数，输入为产品列表 + 字段字典 + 颜色字典，便于单测。
function searchProducts(products, fields, colors, rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return [];
  const fieldByCode = new Map((fields || []).map(field => [field.code, field]));
  const colorByCode = new Map((colors || []).map(color => [color.code, color]));
  const hit = (...vals) => vals.filter(Boolean).some(v => String(v).toLowerCase().includes(q));

  const results = [];
  for (const product of products || []) {
    const productHit = hit(product.name, product.shortName, product.displayName,
      product.specs?._shortName, product.model, product.productType, product.ownership)
      || Object.entries(product.specs || {}).some(([code, value]) => {
        if (code.startsWith('_')) return false;
        const field = fieldByCode.get(code);
        return hit(value, code, field?.nameZh, field?.nameEn, field?.nameDe);
      })
      || (product.fitments || []).some(fit => hit(fit.vehicleModel, fit.note));

    const matchedSkus = [];
    for (const sku of product.skus || []) {
      const color = colorByCode.get(sku.color);
      const exact = String(sku.sku || '').toLowerCase() === q;
      const skuHit = exact || hit(sku.sku, sku.spec, sku.region, sku.color, sku.colorName,
        color?.zh, color?.en, color?.de, color?.ral, sku.ean13)
        || Object.entries(sku.attributes || {}).some(([code, value]) => {
          const field = fieldByCode.get(code);
          return Boolean(field?.searchable) && hit(value, code, field.nameZh, field.nameEn, field.nameDe);
        });
      if (!skuHit) continue;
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
    // 颜色字典命中但 SKU 本身没命中时，上面已按颜色名逐个 SKU 判断，无需再整产品兜底。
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
    });
  }
  results.sort((a, b) => Number(b.exactSku) - Number(a.exactSku)
    || b.matchedSkuCount - a.matchedSkuCount
    || String(a.name).localeCompare(String(b.name)));
  return results.slice(0, 30);
}

module.exports = { searchProducts };
