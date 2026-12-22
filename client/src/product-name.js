// 全后台统一的「产品/车型简写」展示与检索工具：
// 优先使用整车录入的 shortName (specs._shortName)，未填写时自动收敛出短名称；
// 完整中文长名称仍保留于产品编辑页、搜索匹配与 tooltip 悬浮提示。

export const MAX_SHORT_NAME_LENGTH = 32;

export function explicitShortName(product) {
  if (product?.kind && product.kind !== 'vehicle') return '';
  const raw = product?.shortName !== undefined && product?.shortName !== null && String(product.shortName).trim() !== ''
    ? product.shortName
    : product?.specs?._shortName;
  return String(raw ?? '').replace(/\s+/g, ' ').trim();
}

export function sanitizeFolderSegment(value) {
  return String(value ?? '')
    .replace(/[\\/\u0000-\u001f\u007f]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

export function deriveVehicleShortName(product) {
  const explicit = explicitShortName(product);
  if (explicit) return explicit;
  if (product?.kind && product.kind !== 'vehicle') {
    return String(product?.name || product?.productName || product?.model || '').trim();
  }
  const model = sanitizeFolderSegment(product?.model || '');
  let name = sanitizeFolderSegment(product?.name || product?.productName || '');
  if (!name) return model || sanitizeFolderSegment(String(product?.id || '').slice(0, 12)) || '';
  name = name.replace(/^ALSVID\s+/i, '').trim();
  const stripped = name
    .replace(/\s+\d+(?:\.\d+)?\s*(?:寸|英寸|W\b|V\b|Ah\b).*$/i, '')
    .replace(/[\u4e00-\u9fff（(].*$/u, '')
    .replace(/\b(?:e-?bike|ebike)\b/gi, '')
    .replace(/[-_]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped && /^[A-Za-z0-9]/.test(stripped) && stripped.length <= MAX_SHORT_NAME_LENGTH) {
    return sanitizeFolderSegment(stripped);
  }
  return model || sanitizeFolderSegment(name).slice(0, MAX_SHORT_NAME_LENGTH);
}

export function productShortName(product, fallback = '') {
  if (!product) return fallback;
  if (typeof product === 'string') return product;
  if (product.kind && product.kind !== 'vehicle') {
    return String(product.name || product.productName || product.model || fallback).trim();
  }
  const explicit = explicitShortName(product);
  if (explicit) return explicit;
  if (product.displayName) return String(product.displayName).trim();
  return deriveVehicleShortName(product) || String(product.name || product.model || product.id || fallback).trim();
}

export function productFullName(product) {
  return String(product?.name || product?.productName || product?.model || '').trim();
}
