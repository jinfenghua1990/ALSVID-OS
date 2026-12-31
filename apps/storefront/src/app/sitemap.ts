import type { MetadataRoute } from 'next';
import { getCmsSitemap, getProducts, type Locale, siteUrl } from '@/lib/alsvid-api';
import { localeSearchLanguages, vehicleSearchLanguages } from '@/lib/seo';
import { isPrivateSitemapPath } from '@/lib/sitemap-path-policy.mjs';

export const dynamic = 'force-dynamic';

const LOCALES: Locale[] = ['de', 'en', 'zh'];
const STATIC_PUBLIC_PATHS = ['/e-bikes', '/accessories', '/brand', '/dealers', '/services', '/test-ride', '/explore/fc1', '/explore/fc2', '/explore/l7', '/explore/l8', '/explore/cup-holder'] as const;

// 三语 sitemap：默认语言德语，x-default 指向德语。
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [catalogs, pages] = await Promise.all([
    Promise.all(LOCALES.map(async (locale) => [locale, await getProducts(locale)] as const)),
    getCmsSitemap(),
  ]);

  const homeLanguages = Object.fromEntries(LOCALES.map((code) => [code, `${siteUrl}/${code}`]));
  const entries = new Map<string, MetadataRoute.Sitemap[number]>();
  const addEntry = (item: MetadataRoute.Sitemap[number]) => {
    if (!entries.has(item.url)) entries.set(item.url, item);
  };

  for (const code of LOCALES) {
    addEntry({
      url: `${siteUrl}/${code}`,
      alternates: { languages: { ...homeLanguages, 'x-default': `${siteUrl}/de` } },
    });
  }

  for (const path of STATIC_PUBLIC_PATHS) {
    const alternates = localeSearchLanguages(siteUrl, path, LOCALES);
    for (const code of LOCALES) {
      addEntry({ url: `${siteUrl}/${code}${path}`, alternates: { languages: alternates } });
    }
  }

  // 商品：整车与配件分开映射规范 URL，仅包含实际已发布的语言
  const vehiclesBySlug = new Map<string, Set<Locale>>();
  const partsBySlug = new Map<string, Set<Locale>>();
  for (const [locale, products] of catalogs) {
    for (const product of products) {
      if (!product.slug) continue;
      const bucket = product.kind === 'part' ? partsBySlug : vehiclesBySlug;
      const entry = bucket.get(product.slug) || new Set<Locale>();
      entry.add(locale);
      bucket.set(product.slug, entry);
    }
  }
  for (const [slug, languages] of vehiclesBySlug) {
    const alternates = vehicleSearchLanguages(siteUrl, slug, languages);
    for (const locale of languages) {
      addEntry({ url: `${siteUrl}/${locale}/e-bikes/${encodeURIComponent(slug)}`, alternates: { languages: alternates } });
    }
  }
  for (const [slug, languages] of partsBySlug) {
    const alternates = localeSearchLanguages(siteUrl, `/products/${encodeURIComponent(slug)}`, languages);
    for (const locale of languages) {
      addEntry({ url: `${siteUrl}/${locale}/products/${encodeURIComponent(slug)}`, alternates: { languages: alternates } });
    }
  }

  // CMS 页面：只为已发布的语言生成条目，alternates 仅包含同样存在的语言，并在德语可用时补全 x-default
  const available = new Set(pages.map((page) => `${page.locale}|${page.path}`));
  for (const page of pages) {
    if (!LOCALES.includes(page.locale as Locale)) continue;
    if (isPrivateSitemapPath(page.path)) continue;
    const segments = page.path.split('/').filter(Boolean).map(encodeURIComponent);
    if (!segments.length) continue;
    const path = segments.join('/');
    const availableLocales = LOCALES.filter((code) => available.has(`${code}|${page.path}`));
    const alternates = localeSearchLanguages(siteUrl, `/${path}`, availableLocales);
    addEntry({ url: `${siteUrl}/${page.locale}/${path}`, alternates: { languages: alternates } });
  }

  return [...entries.values()];
}
