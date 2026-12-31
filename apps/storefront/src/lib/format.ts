import type { Locale } from './alsvid-api';

const INTL_LOCALE: Record<Locale, string> = { de: 'de-DE', en: 'en-GB', zh: 'zh-CN' };

// 后端金额一律是「最小货币单位的字符串」（如 "129900" 表示 1299.00），
// 绝不直接用浮点做运算，避免分位误差。
export function money(minor: string | number | null | undefined, currency: string, locale: Locale): string {
  if (minor === null || minor === undefined || minor === '') return '—';
  const value = Number(minor);
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat(INTL_LOCALE[locale], {
      style: 'currency',
      currency: currency || 'EUR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value / 100);
  } catch {
    return `${(value / 100).toFixed(2)} ${currency || 'EUR'}`;
  }
}

// 目录/配件价格是「主货币单位」字符串（如 "1999.00" 表示 1.999,00 €），
// 与订单的最小单位金额不同。统一走本地化货币格式，非法值标「—」不直出原始串。
export function catalogPrice(value: string | number | null | undefined, currency: string, locale: Locale): string {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return '—';
  try {
    return new Intl.NumberFormat(INTL_LOCALE[locale], {
      style: 'currency',
      currency: currency || 'EUR',
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency || 'EUR'}`;
  }
}

// 商品/购物车页原内联口径：en 用 en-IE（与上方 en-GB 不同），保持显示不变。
const INTL_LOCALE_IE: Record<Locale, string> = { de: 'de-DE', en: 'en-IE', zh: 'zh-CN' };
export function currencyMajor(value: number, currency: string, locale: Locale): string {
  return new Intl.NumberFormat(INTL_LOCALE_IE[locale], { style: 'currency', currency }).format(value);
}
export function currencyMinor(cents: number, currency: string, locale: Locale): string {
  return currencyMajor(cents / 100, currency, locale);
}

export function formatDate(value: string | null | undefined, locale: Locale): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function formatDateTime(value: string | null | undefined, locale: Locale): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).format(date);
}
