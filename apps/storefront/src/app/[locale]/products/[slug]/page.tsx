import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductPurchaseSection } from '@/components/product-purchase-section';
import { ImmersiveScene } from '@/components/immersive-scene';
import { StickyPurchaseBar } from '@/components/sticky-purchase-bar';
import { ProductTemplateReviewConfirm } from '@/components/product-template-review-confirm';
import { absoluteApiUrl, getAvailability, getProduct, getProductResult, getOffers, getStorefrontListingReviewPreview, siteUrl, type Locale } from '@/lib/alsvid-api';
import { buildListingReviewProduct } from '@/lib/listing-review';
import { brandNode, buildBreadcrumbNode, buildSocialMetadata, localeAlternates, organizationStub, serializeJsonLd, specPropertyNodes, vehicleSearchTitle } from '@/lib/seo';
import { UI } from '@/lib/ui-text';
import { currencyMajor } from '@/lib/format';

type Props = { params: Promise<{ locale: Locale; slug: string }>; searchParams?: Promise<{ listingReviewToken?: string; parent?: string }> };

const accessoriesLabel: Record<Locale, string> = {
  de: 'Zubehör',
  en: 'Accessories',
  zh: '配件',
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const query = searchParams ? await searchParams : undefined;
  if (query?.listingReviewToken !== undefined) {
    return { title: 'ALSVID · 商品预览', robots: { index: false, follow: false }, referrer: 'no-referrer' };
  }
  const { locale, slug } = await params;
  const product = await getProduct(slug, locale);
  if (!product || product.kind !== 'part') return { title: 'Product unavailable', robots: { index: false, follow: false } };
  const path = `/products/${encodeURIComponent(product.slug)}`;
  return {
    title: vehicleSearchTitle(product.title),
    description: product.description,
    alternates: localeAlternates(siteUrl, locale, path, product.languages),
    ...buildSocialMetadata({
      siteUrl,
      locale,
      path,
      title: product.title,
      description: product.description,
      imageUrl: product.images[0]?.url ? absoluteApiUrl(product.images[0].url) : undefined,
    }),
  };
}

export default async function AccessoryPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const query = await searchParams;
  const productResult = await getProductResult(slug, locale);
  let product = productResult.data;
  const listingReview = query?.listingReviewToken ? await getStorefrontListingReviewPreview(query.listingReviewToken) : null;
  if (query?.listingReviewToken && (!listingReview || listingReview.slug !== slug || listingReview.locale !== locale || !listingReview.document?.languages?.[locale])) {
    return <main role="alert" style={{ padding: 32 }}>商品审核凭证无效或草稿已更新，请回到装修工作台重新开始审核。</main>;
  }
  if (listingReview) {
    product = buildListingReviewProduct({ locale, reviewToken: query!.listingReviewToken!, listingReview, liveProduct: product, kind: 'part' });
  }
  if (!product && !productResult.available && !listingReview) throw new Error('Product data temporarily unavailable');
  if (!product || product.kind !== 'part') notFound();
  const [offers, availability] = await Promise.all([getOffers(product.slug, locale), getAvailability(product.slug, locale)]);
  const eur = offers.filter(x => x.currency === 'EUR');
  const canonicalUrl = `${siteUrl}/${locale}/products/${encodeURIComponent(product.slug)}`;
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      organizationStub(siteUrl),
      brandNode(siteUrl),
      {
        '@type': 'Product',
        '@id': `${canonicalUrl}#product`,
        name: product.title,
        ...(product.description?.trim() ? { description: product.description } : {}),
        brand: { '@id': `${siteUrl}/#brand` },
        ...(specPropertyNodes(product.specifications).length ? { additionalProperty: specPropertyNodes(product.specifications) } : {}),
        sku: eur[0]?.sku || product.productId,
        image: product.images.map(item => absoluteApiUrl(item.url)),
        url: canonicalUrl,
        ...(eur.length > 0 ? {
          offers: eur.map(offer => ({
            '@type': 'Offer',
            sku: offer.sku,
            priceCurrency: offer.currency,
            price: offer.unitPrice,
            itemCondition: 'https://schema.org/NewCondition',
            url: canonicalUrl,
            seller: { '@id': `${siteUrl}/#organization` },
            ...(availability?.items?.find(item => item.sku === offer.sku)
              ? { availability: availability.items.find(item => item.sku === offer.sku)?.available ? 'https://schema.org/PreOrder' : 'https://schema.org/OutOfStock' }
              : availability?.available === null || availability === null
                ? {}
                : { availability: availability.available ? 'https://schema.org/PreOrder' : 'https://schema.org/OutOfStock' }),
          })),
        } : {}),
      },
      {
        ...buildBreadcrumbNode([
          { name: UI.home[locale], item: `${siteUrl}/${locale}` },
          { name: accessoriesLabel[locale], item: `${siteUrl}/${locale}/accessories` },
          { name: product.title, item: canonicalUrl },
        ]),
        '@id': `${canonicalUrl}#breadcrumb`,
      },
    ],
  };

  return (
    <main className="container product-page accessory-page">
      {!listingReview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }} />}
      <nav className="product-crumb" aria-label="breadcrumb"><ol style={{display:'flex',gap:6,listStyle:'none',margin:0,padding:0,flexWrap:'wrap'}}><li><a href={`/${locale}`}>{UI.home[locale]}</a></li><li aria-hidden="true">/</li><li><a href={`/${locale}/accessories`}>{accessoriesLabel[locale]}</a></li><li aria-hidden="true">/</li><li aria-current="page">{product.title}</li></ol></nav>
      <ProductPurchaseSection product={product} locale={locale} offers={eur} availability={availability} />
      {product.detailBlocks?.some(block => !block.hidden) && <section className="product-immersive" id="product-details" data-module-id="ALSVID-P04" data-module="detail">{product.detailBlocks.filter(block => !block.hidden && ((block.type === 'text' && block.text) || (['image', 'video'].includes(block.type) && block.url))).map((block, i) => <ImmersiveScene key={i} scene={block} index={i + 1} alt={product.title} />)}</section>}
      {product.specifications.length > 0 && <section className="product-support-section" id="product-specifications" data-module-id="ALSVID-P05" data-module="specifications"><h2>{locale === 'de' ? 'Technische Daten' : locale === 'en' ? 'Specifications' : '产品参数'}</h2><ul className="spec-list">{product.specifications.map((row, i) => <li key={i}><span>{row.label}</span><strong>{row.value}</strong></li>)}</ul></section>}
      {!!product.fitments?.length && <section className="product-support-section" data-module="fitments"><h2>{locale === 'de' ? 'Kompatibilität' : locale === 'en' ? 'Compatibility' : '适配车型'}</h2><ul className="spec-list">{product.fitments.map((fitment, i) => <li key={`${fitment.model}-${i}`}><span>{fitment.model}</span><strong>{fitment.title}</strong></li>)}</ul></section>}
      <p className="accessory-note">{locale === 'de' ? 'Kompatibilität bitte vor der Bestellung anhand der Produktangaben prüfen.' : locale === 'en' ? 'Please check compatibility against the product specifications before ordering.' : '下单前请根据商品参数确认兼容性。'}</p>
      <StickyPurchaseBar locale={locale} productId={product.productId} initialPrice={eur[0] ? currencyMajor(Number(eur[0].unitPrice), eur[0].currency, locale) : ''} disabled={!eur.length || availability?.available === false} />
      {listingReview && query?.parent && <ProductTemplateReviewConfirm receipt={listingReview.receipt} session={listingReview.session} locale={listingReview.locale} device={listingReview.device} draft={listingReview.draft} parentOrigin={query.parent} messageType="alsvid:storefront-listing-review-confirm" />}
    </main>
  );
}
