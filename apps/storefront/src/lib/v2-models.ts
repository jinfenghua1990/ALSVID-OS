// 全新设计版（v2）车型目录：与原版并存，不覆盖原版路由。
// 原版：/[locale]、/[locale]/e-bikes/[slug]
// 新版：/[locale]/v2、/[locale]/v2/e-bikes/[slug]
// 车型 slug 与图片口径：卡片图与产品页首图必须是同一辆车、同一颜色
// （A1=X7 黑、L1=X8 蓝、A1 Ultra=灰紫 KV、L1 Pro=X5 紫；除 Ultra 外均为
// 车架 ALSVID 原图，已上传素材库 public/published，用公开直链）。
// 禁止再用 fc1 绿车（Ultra 车型）充 A1、fc2 亮紫充 L1
// （X8 无紫色）、hero-black 充 L1 Pro（颜色真相为紫）。
// 价格/参数不在此写死，运行时读已发布商品数据。

export type V2Locale = 'de' | 'en' | 'zh';
export type V2ModelKey = 'a1' | 'l1' | 'a1Ultra' | 'l1Pro';

export interface V2Model {
  key: V2ModelKey;
  name: string;
  slug: string;
  aliases: string[];
  image: string;
  heroImage: string;
  dark: boolean;
  // 首图呈现：摄影 KV 用 cover 全幅；目录/影棚原图用 contain 整车可见，
  // 不裁切、不压深底，避免首图黑屏/只剩局部。
  heroFit: 'cover' | 'contain';
  tagline: Record<V2Locale, string>;
}

export const V2_MODELS: V2Model[] = [
  {
    key: 'a1',
    name: 'A1',
    slug: 'carbon-e-bike-klapprad-a1',
    aliases: ['a1'],
    image: 'https://api.alsvidbike.com/api/media/originals/A1/%E4%B8%BB%E5%9B%BE/01a2d42f-1586-726b-bb9f-c90a0de73ceb-a1-x7-black-alsvid.webp',
    heroImage: 'https://api.alsvidbike.com/api/media/originals/A1/%E4%B8%BB%E5%9B%BE/01a2d42f-1586-726b-bb9f-c90a0de73ceb-a1-x7-black-alsvid.webp',
    dark: false,
    heroFit: 'contain',
    tagline: {
      de: 'Der kompakte Einstieg ins Carbon-Faltrad',
      en: 'The compact entry into carbon folding',
      zh: '碳纤维折叠的紧凑入门款',
    },
  },
  {
    key: 'l1',
    name: 'L1',
    slug: 'carbon-e-bike-klapprad-l1',
    aliases: ['l1'],
    image: 'https://api.alsvidbike.com/api/media/originals/L1/%E4%B8%BB%E5%9B%BE/01a2d42f-9acf-7e77-bfd6-1534c3708a0b-l1-x8-blue-alsvid.webp',
    heroImage: 'https://api.alsvidbike.com/api/media/originals/L1/%E4%B8%BB%E5%9B%BE/01a2d42f-9acf-7e77-bfd6-1534c3708a0b-l1-x8-blue-alsvid.webp',
    dark: false,
    heroFit: 'contain',
    tagline: {
      de: 'Leicht und wendig für die Stadt',
      en: 'Light and nimble for the city',
      zh: '轻巧灵活的城市款',
    },
  },
  {
    key: 'a1Ultra',
    name: 'A1 Ultra',
    slug: 'carbon-e-bike-klapprad-a1-ultra',
    aliases: ['a1-ultra'],
    image: '/images/a1-ultra/a1-ultra-side-transparent-4k.png',
    heroImage: '/images/a1-ultra/a1-ultra-europe-street-kv-4k.jpg',
    dark: false,
    heroFit: 'cover',
    tagline: {
      de: 'Das Flaggschiff mit Tiefeinstieg',
      en: 'The flagship with low-step frame',
      zh: '低跨点旗舰款',
    },
  },
  {
    key: 'l1Pro',
    name: 'L1 Pro',
    slug: 'carbon-e-bike-klapprad-mittelmotor-l1-pro',
    aliases: ['l1-pro'],
    image: 'https://api.alsvidbike.com/api/media/originals/L1%20PRO/%E4%B8%BB%E5%9B%BE/01a2d430-0828-7ae6-bfba-bd2b6c7e3c5c-l1pro-x5-purple-alsvid.webp',
    heroImage: 'https://api.alsvidbike.com/api/media/originals/L1%20PRO/%E4%B8%BB%E5%9B%BE/01a2d430-0828-7ae6-bfba-bd2b6c7e3c5c-l1pro-x5-purple-alsvid.webp',
    dark: false,
    heroFit: 'contain',
    tagline: {
      de: 'Mittelmotor-Power für längere Strecken',
      en: 'Mid-motor power for longer rides',
      zh: '中置电机，长距离更从容',
    },
  },
];

export function resolveV2Model(slug: string): V2Model | null {
  const normalized = String(slug || '').trim().toLowerCase();
  return V2_MODELS.find((model) => model.slug === normalized || model.aliases.includes(normalized)) || null;
}

export function v2HomePath(locale: V2Locale): string {
  return `/${locale}/v2`;
}

export function v2ProductPath(locale: V2Locale, slug: string): string {
  return `/${locale}/v2/e-bikes/${encodeURIComponent(slug)}`;
}

export function classicHomePath(locale: V2Locale): string {
  return `/${locale}`;
}

export function classicProductPath(locale: V2Locale, slug: string): string {
  return `/${locale}/e-bikes/${encodeURIComponent(slug)}`;
}

export interface V2Spec {
  label: string;
  value: string;
}

// 大数字带只挑已发布参数里带数字的短值，最多 4 项；没有就返回空，
// 页面回落到全系共同已发布口径，绝不编造单车参数。
export function pickCoreSpecs(specifications: V2Spec[] | undefined, limit = 4): V2Spec[] {
  if (!Array.isArray(specifications)) return [];
  const seen = new Set<string>();
  const picked: V2Spec[] = [];
  for (const row of specifications) {
    const label = String(row?.label || '').trim();
    const value = String(row?.value ?? '').trim();
    if (!label || !value || value.length > 28 || !/\d/.test(value)) continue;
    const dedupeKey = label.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    picked.push({ label, value });
    if (picked.length >= limit) break;
  }
  return picked;
}

export interface V2Price {
  currency: string;
  unitPrice: string;
}

// 最低已发布价（主货币单位字符串）；无有效报价返回 null，页面显示询价口径。
export function lowestPrice(prices: V2Price[] | undefined): V2Price | null {
  if (!Array.isArray(prices)) return null;
  let best: V2Price | null = null;
  let bestAmount = Number.POSITIVE_INFINITY;
  for (const price of prices) {
    // V2 offers and checkout currently use EUR. Do not compare or relabel other currencies.
    if (price?.currency !== 'EUR' || !/^\d+(?:\.\d{1,2})?$/.test(price.unitPrice)) continue;
    const amount = Number(price.unitPrice);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    if (amount < bestAmount) {
      bestAmount = amount;
      best = { currency: price.currency, unitPrice: String(price.unitPrice) };
    }
  }
  return best;
}
