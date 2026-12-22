import type { Metadata } from 'next';
import Link from 'next/link';
import { CollectionCards } from '@/components/collection-cards';
import { getProducts, siteUrl, type Locale } from '@/lib/alsvid-api';

const copy = {
  zh: { title: 'ALSVID 配件', description: '查看当前已发布的 ALSVID 原厂配件。', empty: '目前没有已发布的配件商品。请稍后再来查看。', bikes: '浏览整车' },
  en: { title: 'ALSVID Accessories', description: 'Browse currently published ALSVID accessories.', empty: 'There are no published accessories at the moment. Please check again later.', bikes: 'Browse bikes' },
  de: { title: 'ALSVID Zubehör', description: 'Entdecken Sie aktuell veröffentlichte ALSVID Zubehörprodukte.', empty: 'Derzeit sind keine Zubehörprodukte veröffentlicht. Bitte schauen Sie später wieder vorbei.', bikes: 'E-Bikes ansehen' },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const text = copy[locale];
  return {
    title: text.title,
    description: text.description,
    alternates: { canonical: `${siteUrl}/${locale}/accessories` },
  };
}

export default async function AccessoriesPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const [text, products] = [copy[locale], await getProducts(locale, undefined, 'part')];

  return <main className="container catalog">
    <p className="eyebrow">ALSVID / ACCESSORIES</p>
    <h1>{text.title}</h1>
    {products.length > 0
      ? <CollectionCards products={products} locale={locale} allowCompare={false} productType="part" />
      : <section className="catalog-category-empty" aria-live="polite">
          <p>{text.empty}</p>
          <Link href={`/${locale}/e-bikes`}>{text.bikes} →</Link>
        </section>}
  </main>;
}
