// 呈现层颜色纠正（不改后台主数据、不改询价 SKU）：
// - A1 Ultra 以灰紫 KV 为准（用户拍板，不是绿色）：后台 GRY 在前台按灰紫
//   呈现，询价仍用原 SKU（价格/库存都挂在它身上）；新增的 GRN 绿色 SKU
//   在选配呈现中隐藏，不作为可选颜色出现。
// - L1 Pro 后台 SKU 仍为 GRY，但实车/图片为紫色，前台按紫色呈现，SKU 不变。
// 其它车型、其它颜色代码一律原样呈现，后台日后新增真实颜色不会被吞掉。

export type OfferPresentationLocale = 'de' | 'en' | 'zh';

export const A1_ULTRA_SLUG = 'carbon-e-bike-klapprad-a1-ultra';
export const L1_PRO_SLUG = 'carbon-e-bike-klapprad-mittelmotor-l1-pro';

const GREY_CODES = new Set(['GRY', 'GREY', 'GRAY']);
const GREEN_CODES = new Set(['GRN', 'GREEN']);
const PURPLE_CODES = new Set(['PUR', 'PURPLE', 'VIOLETT']);

// 色卡值按实车/KV 取：A1 Ultra 灰紫（KV 车架的灰紫色）、L1 Pro 深紫
// （图片为深梅紫），不用后台 GRN 的 #cccccc 占位灰，也不用偏亮的通用紫。
export const COLOR_SWATCHES: Record<string, string> = {
  BLK: '#222725', BLACK: '#222725',
  GRY: '#929997', GREY: '#929997', GRAY: '#929997',
  BLU: '#315f8a', BLUE: '#315f8a',
  SIL: '#c8ccca', SILVER: '#c8ccca',
  RED: '#a33b35',
  WHT: '#ffffff', WHITE: '#ffffff',
  GRN: '#1e4d38', GREEN: '#1e4d38',
  PUR: '#5e3a52', PURPLE: '#5e3a52', VIOLETT: '#5e3a52',
  GREY_PURPLE: '#5d576b',
};

export function colorSwatch(value: string): string {
  return COLOR_SWATCHES[String(value || '').trim().toUpperCase()] || '';
}

// 配置代码不直接暴露给消费者：颜色代码映射为人话，未知代码原样保留
// （可能是已录入的人话）。
const COLOR_LABELS: Record<string, Record<OfferPresentationLocale, string>> = {
  GRY: { de: 'Grau', en: 'Grey', zh: '灰色' },
  GREY: { de: 'Grau', en: 'Grey', zh: '灰色' },
  GRAY: { de: 'Grau', en: 'Grey', zh: '灰色' },
  PUR: { de: 'Violett', en: 'Purple', zh: '紫色' },
  PURPLE: { de: 'Violett', en: 'Purple', zh: '紫色' },
  VIOLETT: { de: 'Violett', en: 'Purple', zh: '紫色' },
  BLK: { de: 'Schwarz', en: 'Black', zh: '黑色' },
  BLACK: { de: 'Schwarz', en: 'Black', zh: '黑色' },
  WHT: { de: 'Weiß', en: 'White', zh: '白色' },
  WHITE: { de: 'Weiß', en: 'White', zh: '白色' },
  SIL: { de: 'Silber', en: 'Silver', zh: '银色' },
  BLU: { de: 'Blau', en: 'Blue', zh: '蓝色' },
  RED: { de: 'Rot', en: 'Red', zh: '红色' },
  GRN: { de: 'Grün', en: 'Green', zh: '绿色' },
  GREEN: { de: 'Grün', en: 'Green', zh: '绿色' },
  GREY_PURPLE: { de: 'Grauviolett', en: 'Grey-purple', zh: '灰紫色' },
};

export function humanColor(value: string, locale: OfferPresentationLocale): string {
  return COLOR_LABELS[String(value || '').trim().toUpperCase()]?.[locale] || value;
}

export function displayColorCode(slug: string | undefined | null, color: string | undefined | null): string {
  const raw = String(color || '').trim();
  const code = raw.toUpperCase();
  if (slug === A1_ULTRA_SLUG && GREY_CODES.has(code)) return 'GREY_PURPLE';
  if (slug === L1_PRO_SLUG && (GREY_CODES.has(code) || PURPLE_CODES.has(code))) return 'PUR';
  return raw;
}

export type PresentableOffer = {
  sku: string;
  spec?: string;
  color?: string;
  currency: string;
};

// 只改呈现颜色、保留原 SKU/价格/图片；不去重，供询价袋按原 SKU 回查时用，
// 避免已在袋中的原 SKU 因选配去重/隐藏而查不到价格。
export function mapOfferColors<T extends PresentableOffer>(slug: string | undefined | null, offers: T[]): T[] {
  return offers.map(offer => ({ ...offer, color: displayColorCode(slug, offer.color) }));
}

// 选配呈现：先隐藏 A1 Ultra 的 GRN 绿色 SKU，再映射颜色；同规格+同呈现
// 颜色+同币种只留一条，优先颜色代码本身已正确的那条，其价格/库存/图片
// 随之生效；询价提交的仍是保留下来的那条原 SKU。
export function presentOffers<T extends PresentableOffer>(slug: string | undefined | null, offers: T[]): T[] {
  const byKey = new Map<string, { offer: T; exact: boolean }>();
  const order: string[] = [];
  for (const offer of offers) {
    if (slug === A1_ULTRA_SLUG && GREEN_CODES.has(String(offer.color || '').trim().toUpperCase())) continue;
    const display = displayColorCode(slug, offer.color);
    const presented = { ...offer, color: display };
    const key = [String(offer.spec || '').trim().toUpperCase(), display.toUpperCase(), offer.currency].join('|');
    const exact = String(offer.color || '').trim().toUpperCase() === display.toUpperCase();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { offer: presented, exact });
      order.push(key);
    } else if (exact && !existing.exact) {
      byKey.set(key, { offer: presented, exact });
    }
  }
  return order.map(key => byKey.get(key)!.offer);
}
