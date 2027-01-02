import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { getAvailability, getOffers, getProductResult, siteUrl, type Locale } from '@/lib/alsvid-api';
import { getA1UltraStaticProduct } from '@/lib/a1-ultra-product-data';
import { presentOffers } from '@/lib/offer-presentation';
import { resolveV2Model, v2ProductPath } from '@/lib/v2-models';
import { V2Product } from '@/components/v2/v2-product';

// 全新设计版产品页（四款车型，与原版 /[locale]/e-bikes/[slug] 并存）。
// 短别名（a1 / l1 / a1-ultra / l1-pro）308 到规范 slug；非四款车型 404，
// 不与原版详情页抢收录：noindex + canonical 指回原版。
type Props = { params: Promise<{ locale: Locale; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const model = resolveV2Model(slug);
  if (!['de', 'en', 'zh'].includes(locale) || !model) {
    return { title: 'ALSVID', robots: { index: false, follow: false } };
  }
  return {
    title: `ALSVID ${model.name} · Neues Design`,
    robots: { index: false, follow: false },
    alternates: { canonical: `${siteUrl}/${locale}/e-bikes/${encodeURIComponent(model.slug)}` },
  };
}

export default async function V2ProductPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  const model = resolveV2Model(slug);
  if (!model) notFound();
  if (slug !== model.slug) permanentRedirect(v2ProductPath(locale, model.slug));

  const productResult = await getProductResult(model.slug, locale);
  let product = productResult.data;
  const staticData = productResult.notFound && !product && model.key === 'a1Ultra' ? getA1UltraStaticProduct(locale) : null;
  if (!product && staticData) product = staticData.product;
  // API 故障不能当 404（与原版详情页同口径）。
  if (!product && !productResult.available) throw new Error('Product data temporarily unavailable');
  if (!product || product.kind !== 'vehicle') notFound();

  const [allOffers, availability] = await Promise.all([
    staticData ? Promise.resolve(staticData.offers) : getOffers(product.slug, locale),
    staticData ? Promise.resolve(staticData.availability) : getAvailability(product.slug, locale),
  ]);
  const offers = presentOffers(product.slug, allOffers.filter((offer) => offer.currency === 'EUR'));

  return <V2Product locale={locale} model={model} product={product} offers={offers} availability={availability} />;
}

export const dynamic = 'force-dynamic';
