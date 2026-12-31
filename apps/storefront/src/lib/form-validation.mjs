// 前台表单自定义校验（第五块复测）：原生气泡语言随浏览器、与页面三语不一致，
// 因此邮箱/数量等规则统一在此判定，文案由各组件按 locale 就近展示。
export function isValidEmail(value) {
  const v = String(value ?? '').trim();
  return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}

// 数量 1–100 整数。返回错误原因而非笼统提示，文案对因：
// 'empty' 未填 / 'integer' 非整数 / 'min' 小于 1 / 'max' 大于 100 / null 合法。
export function quantityErrorKind(raw) {
  if (raw === null || raw === undefined) return 'empty';
  if (typeof raw === 'string' && raw.trim() === '') return 'empty';
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (Number.isNaN(n)) return typeof raw === 'number' ? 'empty' : 'integer';
  if (!Number.isSafeInteger(n)) return 'integer';
  if (n < 1) return 'min';
  if (n > 100) return 'max';
  return null;
}
