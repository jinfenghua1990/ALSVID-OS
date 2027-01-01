// 共享 SEO 工具：标题归一、多语言 hreflang/canonical、社交分享卡片、JSON-LD 结构化数据与分析脚本校验。
//
// 问题来源：从正式站迁过来的 SEO 标题本身就是「电池设计 | ALSVID」这种带品牌后缀的
// 完整标题，而 layout 的 title template 又会补一次 `%s · ALSVID`，渲染出来变成
// 「电池设计 | ALSVID · ALSVID」——重复品牌后缀会稀释标题的相关性。
//
// 处理原则：CMS 里保留原文（它是对照正式站的依据），只在渲染时去掉后缀，
// 由 template 统一补一次。这样后台手填的标题也不会出问题。
const BRAND_SUFFIX = /\s*[|·—–-]\s*ALSVID\s*$/i;

export const SUPPORTED_LOCALES = ['de', 'en', 'zh'] as const;
export type SeoLocale = (typeof SUPPORTED_LOCALES)[number];

const OG_LOCALE_MAP: Record<SeoLocale, string> = {
  de: 'de_DE',
  en: 'en_US',
  zh: 'zh_CN',
};

const DEFAULT_SHARE_IMAGE_PATH = '/images/a1-ultra/a1-ultra-studio-kv-4k.jpg';

const COLOR_NAMES: Record<string, Record<SeoLocale, string>> = {
  BLK: { de: 'Schwarz', en: 'Black', zh: '黑色' },
  BLACK: { de: 'Schwarz', en: 'Black', zh: '黑色' },
  GRY: { de: 'Grau', en: 'Grey', zh: '灰色' },
  GREY: { de: 'Grau', en: 'Grey', zh: '灰色' },
  GRAY: { de: 'Grau', en: 'Grey', zh: '灰色' },
  SIL: { de: 'Silber', en: 'Silver', zh: '银色' },
  SLV: { de: 'Silber', en: 'Silver', zh: '银色' },
  SILVER: { de: 'Silber', en: 'Silver', zh: '银色' },
  BLU: { de: 'Blau', en: 'Blue', zh: '蓝色' },
  BLUE: { de: 'Blau', en: 'Blue', zh: '蓝色' },
  RED: { de: 'Rot', en: 'Red', zh: '红色' },
  WHT: { de: 'Weiß', en: 'White', zh: '白色' },
  WHITE: { de: 'Weiß', en: 'White', zh: '白色' },
  GRN: { de: 'Grün', en: 'Green', zh: '绿色' },
  GREEN: { de: 'Grün', en: 'Green', zh: '绿色' },
  PUR: { de: 'Violett', en: 'Purple', zh: '紫色' },
  PURPLE: { de: 'Violett', en: 'Purple', zh: '紫色' },
  GREY_PURPLE: { de: 'Grauviolett', en: 'Grey-purple', zh: '灰紫色' },
};

export function pageTitle(raw: string | undefined | null, fallback = ''): string {
  const value = String(raw || '').trim();
  if (!value) return fallback;
  const stripped = value.replace(BRAND_SUFFIX, '').trim();
  return stripped || value;
}

// 三语首页兜底标题都带品类词：纯口号标题（Für Freiheit entwickelt /
// Engineered for freedom / 为自由而生）对搜索与 AI 摘要没有品类信号。
// CMS 明确填写的 SEO 标题仍然优先。
const HOME_DEFAULTS: Record<string, { title: string; description: string }> = {
  de: {
    title: 'Carbon-E-Falträder',
    description: 'Entdecke die faltbaren Carbon-E-Bikes von ALSVID. Vergleiche Modelle, Faltmaße und technische Daten.',
  },
  en: {
    title: 'Carbon Folding E-Bikes',
    description: 'Discover ALSVID lightweight carbon folding e-bikes. Compare models, folded dimensions and technical specifications.',
  },
  zh: {
    title: '碳纤维折叠电动自行车',
    description: '了解 ALSVID 轻量化碳纤维折叠电动自行车，对比车型、折叠尺寸与技术参数。',
  },
};

export function homeSearchMetadata(locale: string, title: string | undefined, description: string | undefined, tagline: string, fallbackDescription: string) {
  const customTitle = pageTitle(title).replace(/^ALSVID\s*[|·—–-]\s*/i, '').trim();
  const defaults = HOME_DEFAULTS[locale];
  const useDefault = !!defaults && (!customTitle || customTitle === tagline);
  return {
    title: useDefault ? defaults.title : customTitle || tagline,
    description: description?.trim() || (useDefault ? defaults.description : fallbackDescription),
  };
}

function normalizePathSuffix(pathSuffix: string): string {
  const trimmed = String(pathSuffix || '').trim();
  if (!trimmed || trimmed === '/') return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export function localeSearchLanguages(siteUrl: string, pathSuffix: string, available: Iterable<string> = SUPPORTED_LOCALES) {
  const languages = new Set(available);
  const suffix = normalizePathSuffix(pathSuffix);
  const result: Record<string, string> = {};
  for (const locale of SUPPORTED_LOCALES) {
    if (languages.has(locale)) result[locale] = `${siteUrl}/${locale}${suffix}`;
  }
  if (result.de) result['x-default'] = result.de;
  return result;
}

export function localeAlternates(siteUrl: string, locale: SeoLocale, pathSuffix: string, available: Iterable<string> = SUPPORTED_LOCALES) {
  const suffix = normalizePathSuffix(pathSuffix);
  return {
    canonical: `${siteUrl}/${locale}${suffix}`,
    languages: localeSearchLanguages(siteUrl, suffix, available),
  };
}

export function vehicleSearchLanguages(siteUrl: string, slug: string, available: Iterable<string>) {
  return localeSearchLanguages(siteUrl, `/e-bikes/${encodeURIComponent(slug)}`, available);
}

export function vehicleSearchTitle(title: string) {
  const normalized = pageTitle(title);
  return /^ALSVID\b/i.test(normalized) ? { absolute: normalized } : normalized;
}

export function buildSocialMetadata({
  siteUrl,
  locale,
  path,
  title,
  description,
  imageUrl,
  imageAlt,
  type = 'website',
}: {
  siteUrl: string;
  locale: SeoLocale;
  path: string;
  title: string;
  description?: string;
  imageUrl?: string;
  imageAlt?: string;
  type?: 'website' | 'product' | 'article';
}) {
  const normalizedTitle = title.includes('ALSVID') ? title : `${pageTitle(title)} · ALSVID`;
  const url = `${siteUrl}/${locale}${normalizePathSuffix(path)}`;
  const usingDefaultImage = !imageUrl?.trim();
  const rawImage = imageUrl?.trim() || `${siteUrl}${DEFAULT_SHARE_IMAGE_PATH}`;
  const resolvedImage = /^https?:\/\//i.test(rawImage)
    ? rawImage
    : `${siteUrl}${rawImage.startsWith('/') ? '' : '/'}${rawImage}`;

  return {
    openGraph: {
      title: normalizedTitle,
      ...(description ? { description } : {}),
      url,
      siteName: 'ALSVID',
      locale: OG_LOCALE_MAP[locale],
      alternateLocale: SUPPORTED_LOCALES.filter((code) => code !== locale).map((code) => OG_LOCALE_MAP[code]),
      type,
      images: [{
        url: resolvedImage,
        // 默认 KV 图尺寸固定（3840×2160）；商品图尺寸随素材而变，不写死以免与实际不符。
        ...(usingDefaultImage ? { width: 3840, height: 2160 } : {}),
        alt: imageAlt?.trim() || normalizedTitle,
      }],
    },
    twitter: {
      card: 'summary_large_image' as const,
      title: normalizedTitle,
      ...(description ? { description } : {}),
      images: [{ url: resolvedImage, alt: imageAlt?.trim() || normalizedTitle }],
    },
  };
}

export function humanizeColorCode(color: string | undefined | null, locale: SeoLocale): string {
  const raw = String(color || '').trim();
  if (!raw) return '';
  return COLOR_NAMES[raw.toUpperCase()]?.[locale] || raw;
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildBreadcrumbNode(items: { name: string; item: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entry.name,
      item: entry.item,
    })),
  };
}

// 商品页结构化数据引用的品牌/组织节点：与 buildOrganizationGraph 同一
// @id 口径，只写已确认的品牌名与站点地址，不编造主体信息。
export function organizationStub(siteUrl: string) {
  return {
    '@type': 'Organization',
    '@id': `${siteUrl}/#organization`,
    name: 'ALSVID',
    url: siteUrl,
    logo: `${siteUrl}/alsvid-logo.png`,
  };
}

export function brandNode(siteUrl: string) {
  return {
    '@type': 'Brand',
    '@id': `${siteUrl}/#brand`,
    name: 'ALSVID',
    url: siteUrl,
  };
}

// FAQ 结构化数据只收录问答都非空的条目；无有效条目返回 null，
// 调用方据此不输出 FAQ 节点，不伪造问答。
export function buildFaqNode(items: { question?: string; answer?: string }[] | undefined | null) {
  const valid = (items || []).filter(item => String(item?.question || '').trim() && String(item?.answer || '').trim());
  if (!valid.length) return null;
  return {
    '@type': 'FAQPage',
    mainEntity: valid.map(item => ({
      '@type': 'Question',
      name: String(item.question).trim(),
      acceptedAnswer: { '@type': 'Answer', text: String(item.answer).trim() },
    })),
  };
}

// 已发布公开参数转 schema.org PropertyValue；标签或值为空的行丢弃，
// 保留真实零值文本，不补造缺失参数。
export function specPropertyNodes(specifications: { label?: string; value?: string }[] | undefined | null) {
  return (specifications || [])
    .filter(row => String(row?.label || '').trim() && String(row?.value ?? '').trim())
    .map(row => ({
      '@type': 'PropertyValue',
      name: String(row.label).trim(),
      value: String(row.value).trim(),
    }));
}

export function buildOrganizationGraph(siteUrl: string, locale: SeoLocale, description: string, models: { name: string; url: string }[] = []) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${siteUrl}/#organization`,
        name: 'ALSVID',
        url: siteUrl,
        logo: {
          '@type': 'ImageObject',
          url: `${siteUrl}/alsvid-logo.png`,
          width: 1086,
          height: 362,
        },
        description,
        brand: { '@id': `${siteUrl}/#brand` },
      },
      brandNode(siteUrl),
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        url: siteUrl,
        name: 'ALSVID',
        inLanguage: [...SUPPORTED_LOCALES],
        publisher: { '@id': `${siteUrl}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: `${siteUrl}/${locale}/search?q={search_term_string}` },
          'query-input': 'required name=search_term_string',
        },
      },
      ...(models.length ? [{
        '@type': 'ItemList',
        '@id': `${siteUrl}/${locale}#models`,
        name: 'ALSVID',
        numberOfItems: models.length,
        itemListElement: models.map((model, index) => ({
          '@type': 'ListItem', position: index + 1, name: model.name, url: model.url,
        })),
      }] : []),
    ],
  };
}

export function buildCollectionPageGraph({
  siteUrl,
  locale,
  path,
  name,
  description,
  homeLabel,
  sectionLabel,
  items,
}: {
  siteUrl: string;
  locale: SeoLocale;
  path: string;
  name: string;
  description: string;
  homeLabel: string;
  sectionLabel?: string;
  items: { name: string; url: string; image?: string }[];
}) {
  const suffix = normalizePathSuffix(path);
  const pageUrl = `${siteUrl}/${locale}${suffix}`;
  const breadcrumbs = [
    { name: homeLabel, item: `${siteUrl}/${locale}` },
    { name: sectionLabel || name, item: pageUrl },
  ];
  const graph: Record<string, unknown>[] = [
    organizationStub(siteUrl),
    {
      '@type': 'CollectionPage',
      '@id': `${pageUrl}#webpage`,
      url: pageUrl,
      name,
      description,
      inLanguage: locale,
      isPartOf: { '@id': `${siteUrl}/#website` },
      about: { '@id': `${siteUrl}/#brand` },
      breadcrumb: { '@id': `${pageUrl}#breadcrumb` },
    },
    { ...buildBreadcrumbNode(breadcrumbs), '@id': `${pageUrl}#breadcrumb` },
  ];
  if (items.length > 0) {
    graph.push({
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        url: item.url,
        ...(item.image ? { image: item.image } : {}),
      })),
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}

export function buildWebPageGraph({
  siteUrl,
  locale,
  path,
  name,
  description,
  homeLabel,
  pageLabel,
  type = 'WebPage',
  faqItems,
}: {
  siteUrl: string;
  locale: SeoLocale;
  path: string;
  name: string;
  description: string;
  homeLabel: string;
  pageLabel: string;
  type?: 'WebPage' | 'AboutPage' | 'ContactPage';
  faqItems?: { question: string; answer: string }[];
}) {
  const suffix = normalizePathSuffix(path);
  const pageUrl = `${siteUrl}/${locale}${suffix}`;
  const faq = faqItems ? buildFaqNode(faqItems) : null;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organizationStub(siteUrl),
      {
        '@type': type,
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name,
        description,
        inLanguage: locale,
        isPartOf: { '@id': `${siteUrl}/#website` },
        about: { '@id': `${siteUrl}/#brand` },
        breadcrumb: { '@id': `${pageUrl}#breadcrumb` },
      },
      {
        ...buildBreadcrumbNode([
          { name: homeLabel, item: `${siteUrl}/${locale}` },
          { name: pageLabel, item: pageUrl },
        ]),
        '@id': `${pageUrl}#breadcrumb`,
      },
      ...(faq ? [{ ...faq, '@id': `${pageUrl}#faq`, inLanguage: locale }] : []),
    ],
  };
}

export function analyticsConfigFromEnv(env: Record<string, string | undefined>) {
  const rawDomain = (env.PLAUSIBLE_DOMAIN || env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN || '').trim();
  const rawScript = (env.PLAUSIBLE_SCRIPT_URL || env.NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL || '').trim();
  const googleVerification = (env.GOOGLE_SITE_VERIFICATION || '').trim();

  const plausibleDomain = /^[a-z0-9][a-z0-9.-]{1,252}$/i.test(rawDomain) ? rawDomain : '';
  let plausibleScriptUrl = '';
  if (plausibleDomain && rawScript) {
    if (rawScript.startsWith('/') && !rawScript.startsWith('//')) {
      plausibleScriptUrl = rawScript;
    } else {
      try {
        const parsed = new URL(rawScript);
        if (parsed.protocol === 'https:') plausibleScriptUrl = parsed.toString();
      } catch {
        plausibleScriptUrl = '';
      }
    }
  }

  return {
    plausibleDomain: plausibleScriptUrl ? plausibleDomain : '',
    plausibleScriptUrl,
    googleVerification,
  };
}

// 四款详情的后台描述是同一句模板（仅电机类型不同），搜索/分享卡片里分不清
// 车型。呈现层在描述未包含车型名时把标题前缀拼上，不改后台数据、不编造参数；
// 描述已含标题或为空时原样返回。
export function vehicleSearchDescription(title: string, description: string | undefined | null): string {
  const text = String(description || '').trim();
  const name = pageTitle(title);
  if (!text || !name || text.toLowerCase().includes(name.toLowerCase())) return text;
  return `${name} – ${text}`;
}
