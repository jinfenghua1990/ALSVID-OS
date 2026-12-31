import type { Metadata } from 'next';
import Link from 'next/link';
import { CollectionCards } from '@/components/collection-cards';
import { absoluteApiUrl, getProducts, localeLabels, siteUrl, type Locale } from '@/lib/alsvid-api';
import { buildCollectionPageGraph, buildSocialMetadata, localeAlternates, pageTitle, serializeJsonLd } from '@/lib/seo';

const copy = {
  zh: { title: 'ALSVID 原厂配件与折叠车装备', description: '查看当前已发布的 ALSVID 碳纤维折叠电动自行车原厂配件与实用骑行装备。', empty: '目前没有已发布的配件商品。请稍后再来查看。', bikes: '浏览整车', contact: '联系与支持' },
  en: { title: 'ALSVID Accessories & Folding E-Bike Gear', description: 'Browse currently published original ALSVID accessories and equipment for folding carbon e-bikes.', empty: 'There are no published accessories at the moment. Please check again later.', bikes: 'Browse bikes', contact: 'Contact & support' },
  de: { title: 'ALSVID Zubehör für Carbon-E-Falträder', description: 'Entdecken Sie aktuell veröffentlichtes Original-Zubehör für ALSVID Carbon-E-Falträder.', empty: 'Derzeit sind keine Zubehörprodukte veröffentlicht. Bitte schauen Sie später wieder vorbei.', bikes: 'E-Bikes ansehen', contact: 'Kontakt & Support' },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const text = copy[locale];
  return {
    // 标题模板会补 · ALSVID，前缀再写 ALSVID 会重复品牌
    title: pageTitle(text.title.replace(/^ALSVID\s+/i, '')),
    description: text.description,
    alternates: localeAlternates(siteUrl, locale, '/accessories'),
    ...buildSocialMetadata({ siteUrl, locale, path: '/accessories', title: text.title, description: text.description }),
  };
}

export default async function AccessoriesPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const [text, products] = [copy[locale], await getProducts(locale, undefined, 'part')];
  const jsonLd = buildCollectionPageGraph({
    siteUrl,
    locale,
    path: '/accessories',
    name: text.title,
    description: text.description,
    homeLabel: localeLabels[locale].home,
    sectionLabel: text.title,
    items: products.map(item => ({
      name: item.title,
      url: `${siteUrl}/${locale}/products/${encodeURIComponent(item.slug)}`,
      ...(item.images[0]?.url ? { image: absoluteApiUrl(item.images[0].url) } : {}),
    })),
  });

  return <main className="container catalog">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
    <p className="eyebrow">ALSVID / ACCESSORIES</p>
    <h1>{text.title}</h1>
    {products.length > 0
      ? <CollectionCards products={products} locale={locale} allowCompare={false} productType="part" />
      : <section className="catalog-category-empty" aria-live="polite">
          <p>{text.empty}</p>
          <Link href={`/${locale}/e-bikes`}>{text.bikes} →</Link>
          <Link href={`/${locale}/services#contact`}>{text.contact} →</Link>
        </section>}
  </main>;
}
