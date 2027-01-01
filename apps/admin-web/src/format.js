// 后台共用格式化：此前 money/day/today/cny 等在十余个页面各复制一份且
// 语义有细微差别（空值兜底、币种符号表、UTC/本地日期），这里按原语义
// 分名保留，页面以别名导入，显示结果不变。语义不同的页面本地实现不并入。
export const num = (value) => Number(value || 0);
export const compactCny = (value) => {
  const n = num(value);
  const abs = Math.abs(n);
  if (abs >= 100000000) return `¥${(n / 100000000).toFixed(2)}亿`;
  if (abs >= 10000) return `¥${(n / 10000).toFixed(1)}万`;
  return `¥${n.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`;
};
export const fullCny = (value) => `¥${num(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const cnyWan = (value) => {
  const n = Number(value || 0);
  return Math.abs(n) >= 10000 ? `¥${(n / 10000).toFixed(1)}万` : `¥${n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
export const moneySymbol = (value, currency) => {
  const n = Number(value || 0);
  const symbol = { CNY: '¥', EUR: '€', USD: '$' }[currency] || '';
  return `${symbol}${n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
export const daySlice = (fallback) => (value) => (value ? String(value).slice(0, 10) : fallback);
export const dayLocale = (value) => (value ? new Date(value).toLocaleDateString('zh-CN') : '—');
export const dayTimeLocale = (value) => (value ? new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
export const daysTo = (value) => {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!m) return null;
  const target = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const base = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - base) / 86400000);
};
// 单据默认日期必须用本地日历日：UTC 在 +07 凌晨会差一天（财务/采购单据日期错位）
export const todayIso = () => todayLocal();
export const todayLocal = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};
