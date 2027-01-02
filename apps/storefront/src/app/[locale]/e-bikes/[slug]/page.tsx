import { isShellReviewVisualOnly } from '@/lib/shell-review-context';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { CmsBlocks } from '@/components/cms-blocks';
import { ProductPurchaseSection } from '@/components/product-purchase-section';
import { ModelComparison } from '@/components/model-comparison';
import { catalogPrice, currencyMajor } from '@/lib/format';
import { ProductFlatShowcase } from '@/components/product-flat-showcase';
import { ProductPageNav } from '@/components/product-page-nav';
import { StickyPurchaseBar } from '@/components/sticky-purchase-bar';
import { HeroVisualImage, ImmersiveScene } from '@/components/immersive-scene';
import { StarRating } from '@/components/line-icon';
import { ProductTemplateReviewConfirm } from '@/components/product-template-review-confirm';
import { absoluteApiUrl, getAvailability, getCmsProductTemplate, getOffers, getProductResult, getProducts, getProductTemplateReviewPreview, getStorefrontListingReviewPreview, getReviews, publicApiUrl, publicAssetUrl, type CoreLayout, type Locale, type PerformanceConfig, type PerformanceSpec, type ProductModuleBanner, type ProductModuleCopy, siteUrl } from '@/lib/alsvid-api';
import { buildListingReviewProduct } from '@/lib/listing-review';
import { getA1UltraStaticProduct } from '@/lib/a1-ultra-product-data';
import { UI } from '@/lib/ui-text';
import { cleanProductText, cleanSpecText, specValueHasUnit } from '@/lib/product-text';
import { brandNode, buildBreadcrumbNode, buildFaqNode, buildSocialMetadata, humanizeColorCode, organizationStub, serializeJsonLd, specPropertyNodes, vehicleSearchDescription, vehicleSearchLanguages, vehicleSearchTitle } from '@/lib/seo';
import { optimizedImageProps } from '@/lib/image-src';
import { presentOffers } from '@/lib/offer-presentation';

type Props = { params: Promise<{ locale: Locale; slug: string }>; searchParams?: Promise<{configure?:string;reviewToken?:string;listingReviewToken?:string;parent?:string;componentPreview?:string;style?:string}> };

const A1_ULTRA_CANONICAL_SLUG = 'carbon-e-bike-klapprad-a1-ultra';

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const query = await searchParams;
  if (query?.componentPreview !== undefined || query?.reviewToken !== undefined || query?.listingReviewToken !== undefined) {
    return { title: 'ALSVID · 组件预览', robots: { index: false, follow: false }, referrer: 'no-referrer' };
  }
  const { locale, slug } = await params;
  const result = await getProductResult(slug, locale);
  let product = result.data;
  if (result.notFound && !product && (slug === A1_ULTRA_CANONICAL_SLUG || slug === 'a1-ultra')) {
    product = getA1UltraStaticProduct(locale).product;
  }
  if (!product || product.kind !== 'vehicle') return { title: 'Product unavailable', robots: { index: false, follow: false } };
  const slugPath = `/e-bikes/${encodeURIComponent(product.slug)}`;
  const description = vehicleSearchDescription(product.title, product.description);
  const social = buildSocialMetadata({
    siteUrl,
    locale,
    path: slugPath,
    title: product.title,
    description,
    // OG 图走优化器 1200 宽：原图 PNG 350KB+，分享爬虫抓取慢且易超时。
    imageUrl: product.images[0]?.url ? absoluteApiUrl(optimizedImageProps(product.images[0].url, [1200]).src) : undefined,
    imageAlt: product.title,
    type: 'product',
  });
  return {
    title: vehicleSearchTitle(product.title),
    description,
    alternates: {
      canonical: `${siteUrl}/${locale}${slugPath}`,
      languages: vehicleSearchLanguages(siteUrl, product.slug, product.languages),
    },
    ...social,
  };
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const query = await searchParams;
  const shellVisualOnly = isShellReviewVisualOnly();
  const previewField = query?.componentPreview;
  const style = query?.style;
  const purchaseTrial = previewField === 'purchaseLayout' && (style === 'standard' || style === 'wide-gallery');
  const coreTrial = previewField === 'coreLayout' && (style === 'standard' || style === 'cards');
  const flatTrial = previewField === 'flatShowcaseLayout' && (style === 'flat-full' || style === 'flat-compact');
  if (previewField !== undefined && ((!purchaseTrial && !coreTrial && !flatTrial) || query?.reviewToken || query?.listingReviewToken)) notFound();
  const productResult = await getProductResult(slug, locale);
  let product = productResult.data;
  const listingReview = query?.listingReviewToken ? await getStorefrontListingReviewPreview(query.listingReviewToken) : null;
  if (query?.listingReviewToken && (!listingReview || listingReview.slug !== slug || listingReview.locale !== locale || !listingReview.document?.languages?.[locale])) return <main role="alert" style={{ padding: 32 }}>商品审核凭证无效或草稿已更新，请回到装修工作台重新开始审核。</main>;
  if (listingReview) {
    product = buildListingReviewProduct({
      locale,
      reviewToken: query!.listingReviewToken!,
      listingReview,
      liveProduct: product,
      kind: 'vehicle',
    });
  }
  if (!product && slug === 'a1-ultra' && !listingReview && !previewField && !query?.reviewToken) {
    permanentRedirect(`/${locale}/e-bikes/${A1_ULTRA_CANONICAL_SLUG}`);
  }
  const isA1Ultra = slug === A1_ULTRA_CANONICAL_SLUG;
  const staticData = productResult.notFound && isA1Ultra && !listingReview && !product ? getA1UltraStaticProduct(locale) : null;
  if (!product && staticData) {
    product = staticData.product;
  }
  // API 故障(!available)不能当 404：抛错走 500 可重试，避免已发布车型被搜索引擎删页。
  if (!product && !productResult.available && !listingReview) throw new Error('Product data temporarily unavailable');
  if (!product || product.kind !== 'vehicle') notFound();
  const [allOffers, availabilityResult, reviews, reviewPreview, comparisonVehicles] = await Promise.all([
    coreTrial ? Promise.resolve([]) : staticData ? Promise.resolve(staticData.offers) : getOffers(product.slug, locale),
    coreTrial ? Promise.resolve(null) : staticData ? Promise.resolve(staticData.availability) : getAvailability(product.slug, locale),
    previewField ? Promise.resolve(null) : getReviews(product.productId),
    query?.reviewToken && query.parent ? getProductTemplateReviewPreview(locale, product.productId, query.reviewToken) : Promise.resolve(null),
    // 对比表只在正式详情页读已发布整车；预览/审核态不混入线上数据。
    previewField || query?.reviewToken || listingReview ? Promise.resolve([]) : getProducts(locale, undefined, 'vehicle'),
  ]);
  const availability = availabilityResult;
  if (query?.reviewToken && !reviewPreview) return <main role="alert" style={{ padding: 32 }}>审核预览凭证无效或已失效，请回到装修工作台重新开始审核。</main>;
  const template = reviewPreview?.template ?? await getCmsProductTemplate(locale, product.productId);
  // 呈现层颜色纠正（A1 Ultra 灰紫且隐藏 GRN 绿色 SKU、L1 Pro 紫色），原 SKU 不变。
  const offers = presentOffers(product.slug, allOffers.filter(offer => offer.currency === 'EUR'));
  const design=product.design;
  const visible=(id:string)=>design?.visibility?.[id]!==false;
  const configure=query?.configure==='1';
  const showFlatShowcase=design?.flatShowcaseVisible===true;
  const flatShowcaseLayout=design?.flatShowcaseLayout==='flat-compact'?'flat-compact':'flat-full';
  const showPurchase=design?.purchaseVisible!==false||(configure&&!showFlatShowcase);
  const purchaseHref=(showPurchase||showFlatShowcase)?'#product-purchase':`/${locale}/e-bikes/${encodeURIComponent(product.slug)}?configure=1#product-purchase`;
  const visual=design?.visual?.url?design.visual:undefined;
  const heroFirst = visible('P02') && visual?.placement === 'hero-first' && visual.mediaType === 'image' && !visual.hidden && !!visual.url;
  const faqTitle={zh:'常见问题',de:'Häufige Fragen',en:'Frequently asked questions'}[locale];
  const productLayout = template?.productLayout || { gallery: 'standard', specifications: 'list', reviews: 'list' };
  if (purchaseTrial) {
    return <main className="product-component-trial">
      <ProductPurchaseSection product={product} locale={locale} offers={offers} availability={availability}
        galleryStyle={productLayout.gallery} galleryPriority={!heroFirst} layoutOverride={style} preview/>
    </main>;
  }
  if (flatTrial) {
    return <main className="product-component-trial product-component-trial--flat">
      <ProductFlatShowcase product={product} locale={locale} offers={offers} availability={availability}
        layout={style} preview/>
    </main>;
  }
  if (coreTrial) {
    const config = template?.performance;
    const specs = template?.performanceSpecs ?? [];
    const hasParameters = config?.showParameters !== false && specs.length > 0;
    return <main className="product-component-trial product-component-trial--core" style={{background:design?.background}}>
      <PerformanceBlock config={config} specs={specs} layout={style} alt={product.title} legacyHref="" locale={locale}/>
      {!hasParameters && <p className="product-component-trial__empty">
        {{ zh: '当前车型暂无可展示的核心参数。', en: 'No core specifications are available for this model.', de: 'Für dieses Modell sind keine Kerndaten verfügbar.' }[locale]}
      </p>}
    </main>;
  }
  const productContentKeys = new Set(['hero', 'twoColumn', 'image', 'carousel', 'divider', 'spacer', 'video', 'features', 'faq', 'cta', 'promoBanner', 'comparison', 'reviews', 'accessories', 'manuals']);
  const templateBlocks = template?.blocks.filter(block => block.visible !== false && productContentKeys.has(block.componentKey)) || [];
  const specsModule = template?.blocks.find(block => block.componentKey === 'specs' && block.visible !== false);
  // 规格仍在原来的固定业务区，优先读取模板主档参数绑定；若未配置或过渡期，平滑回退至商品原规格
  const rawSpecs = template?.masterSpecs ?? ((specsModule?.data?.specifications && specsModule.data.specifications.length > 0) ? specsModule.data.specifications : (product.specifications || []));
  const specifications: { code?:string;label: string; value: string }[] = rawSpecs.filter((row: { code?:string;label: string; value: string }) => !isZeroPackageWeight(row)).map((row: { code?:string;label: string; value: string; unit?: string }) => {
    const value = cleanSpecText(String(row.value), locale);
    return {
      code: row.code,
      label: cleanProductText(row.label, locale),
      value: value + (row.unit && !specValueHasUnit(value, row.unit) ? ' ' + row.unit : ''),
    };
  });
  // P05 分组只决定展示，不修改主档字段或数值。
  const specGroups=groupSpecifications(specifications,locale);
  const productUrl = `${siteUrl}/${locale}/e-bikes/${encodeURIComponent(product.slug)}`;
  const faqNode = visible('P08') && design?.faq?.length ? buildFaqNode(design.faq) : null;
  const specNodes = specPropertyNodes(specifications);
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      organizationStub(siteUrl),
      brandNode(siteUrl),
      {
        '@type': 'ProductGroup', '@id': `${productUrl}#group`, productGroupID: product.slug,
        name: product.title, ...(product.description?.trim() ? { description: vehicleSearchDescription(product.title, product.description) } : {}), productGroupName: product.title, variesBy: ['https://schema.org/color'],
        brand: { '@id': `${siteUrl}/#brand` }, model: product.model,
        ...(specNodes.length ? { additionalProperty: specNodes } : {}),
        image: product.images.map(item => absoluteApiUrl(item.url)),
        url: productUrl,
        inLanguage: locale,
        hasVariant: offers.map(offer => {
          const colorLabel = humanizeColorCode(offer.color, locale);
          return {
            '@type': 'Product', name: `${product.title} ${offer.spec} ${colorLabel}`.trim(), sku: offer.sku, ...(colorLabel ? { color: colorLabel } : {}), model: product.model,
            brand: { '@id': `${siteUrl}/#brand` },
            ...(product.description?.trim() ? { description: vehicleSearchDescription(product.title, product.description) } : {}),
            image: (offer.images?.length ? offer.images : product.images).filter(item => item.url?.trim()).map(item => absoluteApiUrl(item.url)),
            isVariantOf: { '@id': `${productUrl}#group` },
            // 询价模式（无在线支付）：seller 指向品牌实体，availability 保持真实库存口径，
            // 不补未公布的运费/退货/含税字段。
            offers: { '@type': 'Offer', sku: offer.sku, priceCurrency: offer.currency, price: offer.unitPrice, itemCondition: 'https://schema.org/NewCondition', url: productUrl, seller: { '@id': `${siteUrl}/#organization` }, ...(availability?.items?.find(item => item.sku === offer.sku) ? { availability: availability.items.find(item => item.sku === offer.sku)?.available ? 'https://schema.org/PreOrder' : 'https://schema.org/OutOfStock' } : availability?.available === null || availability === null ? {} : { availability: availability.available ? 'https://schema.org/PreOrder' : 'https://schema.org/OutOfStock' }) },
          };
        }),
        ...(reviews?.counts.total ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: reviews.counts.average, reviewCount: reviews.counts.total } } : {}),
      },
      {
        ...buildBreadcrumbNode([
          { name: UI.home[locale], item: `${siteUrl}/${locale}` },
          { name: UI.catalogTitle[locale], item: `${siteUrl}/${locale}/e-bikes` },
          { name: product.title, item: productUrl },
        ]),
        '@id': `${productUrl}#breadcrumb`,
      },
      ...(faqNode ? [{ ...faqNode, '@id': `${productUrl}#faq`, inLanguage: locale }] : []),
    ],
  };

  // 四项参数只使用 CMS 从公开商品主档读取的值；缺失字段保持隐藏，不填造默认值。
  // CMS 未配置四项时，从同一已发布参数主档（P05）按优先序挑至多四项短数值
  // 做大数字呈现，排除零值/包装重/重复值；后台一旦配置即以配置为准。
  const coreSpecs = dedupeCoreSpecs(template?.performanceSpecs?.length ? template.performanceSpecs : pickCoreSpecs(specifications));
  const coreContent = design?.coreVisible !== false;
  // 详情主体定稿：P01、P02、P04—P10；旧评价和政策附加区保留。
  const modules = template?.modules;
  const banners = ([
    { key: 'marketing', banner: modules?.marketing },
    { key: 'reserved4', banner: modules?.reserved4 },
  ] as { key: string; banner: ProductModuleBanner | undefined }[]).filter((row): row is { key: string; banner: ProductModuleBanner } => !!row.banner?.enabled && !!(row.banner.imageId || row.banner.title || row.banner.description || row.banner.text || row.banner.href));
  const detailBlocks = (product.detailBlocks || []).filter(block => !block.hidden && ((['image','video'].includes(block.type)&&block.url)||(block.type==='text'&&block.text)));
  const reviewsConfig = modules?.reviews || { enabled: true, limit: 20, style: 'list' };
  const copyModules = [{key:'returns',id:'ALSVID-P12',row:modules?.returns},{key:'other',id:'ALSVID-P13',row:modules?.other}].filter((entry):entry is {key:string;id:string;row:ProductModuleCopy}=>!!entry.row?.enabled&&!!(entry.row.title||entry.row.body));
  const bannerHref = (href: string) => href.replace(/^\/www\/(de|en|zh)\/products(?:\/|$)/, (_, lang: string) => `/${lang}/e-bikes/`);
  return (
    <main className="container product-page product-page--with-nav" data-product-id={product.productId} data-product-slug={product.slug}>
      {!previewField && !query?.reviewToken && !listingReview && !shellVisualOnly && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}></script>}
      {!previewField && !query?.reviewToken && !listingReview && <nav className="product-crumb" aria-label="breadcrumb" style={{fontSize:13,padding:'10px 0'}}><ol style={{display:'flex',gap:6,listStyle:'none',margin:0,padding:0,flexWrap:'wrap'}}><li><a href={`/${locale}`}>{UI.home[locale]}</a></li><li aria-hidden="true">/</li><li><a href={`/${locale}/e-bikes`}>{UI.catalogTitle[locale]}</a></li><li aria-hidden="true">/</li><li aria-current="page">{product.title}</li></ol></nav>}
      <ProductPageNav locale={locale} model={product.model||product.title} hasSpecs={visible('P05')&&specifications.length>0} hasVideo={(visible('P04')&&detailBlocks.some(b=>b.type==='video'))||templateBlocks.some(block=>block.componentKey==='video' && !!block.data?.videoUrl)} purchaseHref={purchaseHref} overviewHref={visible('P02')?'#product-overview':showPurchase||coreContent?'#product-configurator':'#product-details'} hasDownloads={visible('P07')&&!!template?.downloads?.length} />
      {heroFirst && <section id="product-overview" className="product-kv-first" data-module-id="ALSVID-P02" data-module="marketing" aria-label={product.title} style={{backgroundColor:visual?.backgroundColor}}>
        {/* Native source preserves the selected PNG and never crops the full bike. */}
        <HeroVisualImage src={visual!.url!} alt={product.title}/>
      </section>}
      {!showPurchase&&!showFlatShowcase&&<h1 className="sr-only">{product.title}</h1>}
      {(showPurchase||coreContent||showFlatShowcase)&&<ProductPurchaseSection product={product} locale={locale} offers={offers} availability={availability} galleryStyle={productLayout.gallery} galleryPriority={!heroFirst} preview={shellVisualOnly} showPurchase={showPurchase} backgroundOverride={showFlatShowcase&&!showPurchase?'#ffffff':undefined}>
      {showFlatShowcase&&<ProductFlatShowcase product={product} locale={locale} offers={offers} availability={availability} layout={flatShowcaseLayout} preview={shellVisualOnly} standalonePurchase={!showPurchase}/>}
      {coreContent&&<PerformanceBlock config={template?.performance} specs={coreSpecs} layout={design?.coreLayout} alt={product.title} legacyHref="" locale={locale}/>}
      </ProductPurchaseSection>}
      {visible('P02')&&!heroFirst&&<section id="product-overview" className="product-overview-fallback product-visual" data-module-id="ALSVID-P02" data-module="marketing">
      {visual?<><ImmersiveScene scene={{...visual,type:visual.mediaType,title:visual.title||product.title}} index={0} alt={product.title}/>{visual.marketingEnabled&&<div className="product-visual-promo">{visual.marketingText&&<p>{visual.marketingText}</p>}{visual.buttonText&&<a className="product-visual-button" href={purchaseHref}>{visual.buttonText}</a>}</div>}</>:banners.some(x=>x.key==='marketing')?banners.filter(({key})=>key==='marketing').map(({key,banner})=><MarketingBlock key={key} name={key} banner={banner} alt={product.title} href={bannerHref(banner.href)} nested/>):<ImmersiveScene scene={{type:product.images[0]?'image':'text',url:product.images[0]?.url,title:product.title,fit:'contain',animation:'fade'}} index={0} alt={product.title}/>}
      </section>}
      {visible('P04')&&(detailBlocks.length>0||banners.some(x=>x.key==='reserved4')||(!modules?.performance&&modules?.reserved3?.enabled))&&<section className="product-immersive" id="product-details" data-module-id="ALSVID-P04" data-module="detail">
        {!modules?.performance&&modules?.reserved3?.enabled&&<MarketingBlock name="reserved3" banner={modules.reserved3} alt={product.title} href={bannerHref(modules.reserved3.href)} nested/>}
        {banners.filter(({key})=>key==='reserved4').map(({key,banner})=><MarketingBlock key={key} name={key} banner={banner} alt={product.title} href={bannerHref(banner.href)} nested/>)}
        {detailBlocks.map((block,index)=><ImmersiveScene key={index} scene={block} index={index+1} anchor={block.type==='video'&&index===detailBlocks.findIndex(b=>b.type==='video')?'product-video':undefined} alt={product.title}/>)}
      </section>}
      {visible('P05') && specifications.length > 0 && <section className="product-support-section" id="product-specifications" data-module-id="ALSVID-P05" data-module="specifications">
            <h2>{UI.specifications[locale]}</h2>
            {specGroups.map(group=><section key={group.title} className="product-spec-group"><h3>{group.title}</h3>{productLayout.specifications==='table'?<table className="product-spec-table"><tbody>{group.rows.map((row,i)=><tr key={row.code||i}><th>{row.label}</th><td>{row.value}</td></tr>)}</tbody></table>:productLayout.specifications==='accordion'?<details className="product-spec-accordion"><summary>{UI.showSpecifications[locale]}</summary><ul className="spec-list">{group.rows.map((row,i)=><li key={row.code||i}><span>{row.label}</span><strong>{row.value}</strong></li>)}</ul></details>:<ul className="spec-list">{group.rows.map((row,i)=><li key={row.code||i}><span>{row.label}</span><strong>{row.value}</strong></li>)}</ul>}</section>)} 
          </section>}
      {comparisonVehicles.length>=2&&<ModelComparison products={comparisonVehicles} locale={locale} currentSlug={product.slug}/>}
      {visible('P06')&&!!template?.packageSpecs?.filter(row=>!isZeroPackageWeight(row)).length&&<section className="product-support-section" data-module-id="ALSVID-P06" data-module="packaging"><h2>{{zh:'包装清单',de:'Lieferumfang',en:'In the box'}[locale]}</h2><ul className="spec-list">{template.packageSpecs.filter(row=>!isZeroPackageWeight(row)).map(row=>{const value=cleanSpecText(String(row.value),locale);return <li key={row.code}><span>{cleanProductText(row.label,locale)}</span><strong>{value}{row.unit&&!specValueHasUnit(value,row.unit)?' '+row.unit:''}</strong></li>})}</ul></section>}
      {visible('P07')&&!!template?.downloads?.length&&<section className="product-support-section" id="product-downloads" data-module-id="ALSVID-P07" data-module="downloads"><h2>{{zh:'产品下载',de:'Downloads',en:'Downloads'}[locale]}</h2><ul>{template.downloads.map(item=><li key={item.id}><a href={item.downloadUrl} target="_blank" rel="noopener noreferrer">{item.title} · PDF ↗</a></li>)}</ul></section>}
      {visible('P08')&&!!design?.faq?.length&&<section className="product-support-section" data-module-id="ALSVID-P08" data-module="faq"><h2>{faqTitle}</h2>{design.faq.map((item,i)=><details key={i}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</section>}
      {visible('P09')&&product.warranty&&<section className="product-support-section" data-module-id="ALSVID-P09" data-module="warranty"><h2>{UI.warranty[locale]}</h2><p>{product.warranty}</p></section>}
      {visible('P10')&&product.delivery&&<section className="product-support-section" data-module-id="ALSVID-P10" data-module="delivery"><h2>{UI.delivery[locale]}</h2><p>{product.delivery}</p></section>}
      {templateBlocks.filter(block=>!['faq','manuals'].includes(block.componentKey)).map((block) => {
        const isVideo=block.componentKey==='video' && !!block.data?.videoUrl;
        const firstVideo=isVideo && !(visible('P04')&&detailBlocks.some(b=>b.type==='video')) && block.id===templateBlocks.find(item=>item.componentKey==='video' && !!item.data?.videoUrl)?.id;
        const anchor=firstVideo?'product-video':null;
        return anchor ? <div id={anchor} key={block.id}><CmsBlocks blocks={[block]} locale={locale} allowPrimaryHeading={false}/></div> : <CmsBlocks key={block.id} blocks={[block]} locale={locale} allowPrimaryHeading={false}/>;
      })}
      {!!product.relatedAccessories?.length && <section className="product-related"><p className="eyebrow">{UI.relatedAccessories[locale]}</p><h2>{UI.fitsThisModel[locale]}</h2><div className="product-related__grid">{product.relatedAccessories.map(item => <a key={item.productId} href={`/${locale}/products/${encodeURIComponent(item.slug)}`}><div>{item.images[0] ? <img {...optimizedImageProps(publicApiUrl(item.images[0].url),[640,828],'(max-width:720px) 90vw, 33vw')} alt={item.title} loading="lazy" decoding="async"/> : <span className="collection-image__placeholder" aria-hidden="true">{item.title}</span>}</div><strong>{item.title}</strong>{item.prices.length>0&&<small>{item.prices.map(price=>catalogPrice(price.unitPrice,price.currency,locale)).join(' · ')}</small>}</a>)}</div></section>}
      {reviewsConfig.enabled && <section className={`reviews reviews--${productLayout.reviews}`} id="product-reviews" data-module-id="ALSVID-P11" data-module="reviews">
        <p className="eyebrow">{UI.reviews[locale]}</p>
        <h2>{reviews?.counts.total ? `${reviews.counts.average} / 5 · ${reviews.counts.total}` : UI.noReviews[locale]}</h2>
        {(reviews?.items || []).slice(0, reviewsConfig.limit).map(review => <article className="review" key={review.id}><strong><StarRating rating={review.rating} /></strong><p>{review.content}</p>{review.reply && <p className="review-reply">{UI.brandReply[locale]} {review.reply}</p>}</article>)}
      </section>}
      {copyModules.map(({key,id,row}) => <section className="product-business-module product-standard-module" key={key} data-module-id={id} data-module={key}><h2>{row.title || (key==='returns'?UI.returns[locale]:UI.other[locale])}</h2><p>{row.body}</p></section>)}
      {!previewField && !listingReview && offers.length > 0 && (showPurchase || showFlatShowcase) && <StickyPurchaseBar locale={locale} productId={product.productId} model={product.model || product.title} revealAfterId={showPurchase ? 'product-purchase' : undefined} initialPrice={currencyMajor(Number(offers[0].unitPrice), offers[0].currency, locale)} disabled={availability?.available === false} />}
      {reviewPreview && query?.parent && <ProductTemplateReviewConfirm {...reviewPreview} parentOrigin={query.parent}/>}
      {listingReview && query?.parent && <ProductTemplateReviewConfirm receipt={listingReview.receipt} session={listingReview.session} locale={listingReview.locale} device={listingReview.device} draft={listingReview.draft} parentOrigin={query.parent} messageType="alsvid:storefront-listing-review-confirm"/>}
    </main>
  );
}

// 公共模块里的营销组件：三种标准样式（横幅广告 / 图片+文案 / 促销信息条），与后台预览同一套规则
function MarketingBlock({ name, banner, alt, href, nested=false }: { name: string; banner: ProductModuleBanner; alt: string; href: string; nested?:boolean }) {
  const theme = banner.theme || { background: 'none', spacing: 'normal', imageRatio: 'wide', buttonStyle: 'solid' };
  const cls = `product-mkt is-${banner.style} bg-${theme.background} sp-${theme.spacing} ratio-${theme.imageRatio}`;
  const title = banner.title || banner.text;
  const button = banner.buttonText && href ? <a className={`product-mkt__btn is-${theme.buttonStyle}`} href={href}>{banner.buttonText}</a> : null;
  const media = banner.imageId ? <img className="product-mkt__media" {...optimizedImageProps(publicAssetUrl(banner.imageId))} alt={title || alt} loading="lazy" decoding="async" /> : null;
  if (banner.style === 'promoBar') return <section className={cls} data-module={nested?undefined:name} data-module-id={nested?undefined:name==='marketing'?'ALSVID-P02':name==='reserved3'?'ALSVID-P03':'ALSVID-P04'}>{title && <strong>{title}</strong>}{banner.description && <span>{banner.description}</span>}{button}</section>;
  return <section className={cls} data-module={nested?undefined:name} data-module-id={nested?undefined:name==='marketing'?'ALSVID-P02':name==='reserved3'?'ALSVID-P03':'ALSVID-P04'}>{media}{(title || banner.description || button) && <div className="product-mkt__copy">{title && <h2>{title}</h2>}{banner.description && <p>{banner.description}</p>}{button}</div>}</section>;
}

function PerformanceBlock({config,specs,layout,legacy,alt,legacyHref,locale}:{config?:PerformanceConfig;specs:PerformanceSpec[];layout?:CoreLayout;legacy?:ProductModuleBanner;alt:string;legacyHref:string;locale:Locale}) {
  const old = legacy?.enabled && !!(legacy.imageId||legacy.title||legacy.description||legacy.text||legacy.href);
  const rows = config?.showParameters === false ? [] : specs.slice(0,4);
  const media = config?.mediaType==='video'?config.videoId:config?.imageId;
  if (!old && !rows.length && !media && !config?.headline) return null;
  return <section id="product-core-specs" className="product-core-band" data-module="reserved3" data-module-id="ALSVID-P01-02" data-component-style={layout === 'cards' ? 'cards' : 'standard'}>
    {old && legacy && <MarketingBlock name="reserved3" banner={legacy} alt={alt} href={legacyHref} nested/>}
    {media && (config?.mediaType==='video'?<video src={publicAssetUrl(media)} controls playsInline preload="none" style={{display:'block',width:'100%',maxHeight:'75vh',objectFit:'cover'}}/>:<img {...optimizedImageProps(publicAssetUrl(media))} alt={alt} loading="lazy" decoding="async" style={{display:'block',width:'100%',maxHeight:'75vh',objectFit:'cover'}}/>)}
    {config?.headline&&<h2 style={{textAlign:config.alignment,padding:'clamp(20px,4vw,48px)',margin:0,color:'inherit'}}>{config.headline}</h2>}
    {!!rows.length&&<dl className="product-core-specs">
      {rows.map(row=>{const value=cleanSpecText(String(row.value),locale);return <div key={row.code}><dt>{cleanProductText(row.label,locale)}</dt><dd>{value}{row.unit&&!specValueHasUnit(value,row.unit)?' '+row.unit:''}</dd></div>})}
    </dl>}
  </section>;
}

function groupSpecifications(rows:{code?:string;label:string;value:string}[],locale:Locale){
 const titles={zh:['车架系统','电气系统','骑行性能','机械配置','其他规格'],de:['Rahmen','Elektrik','Fahrleistung','Mechanik','Weitere Daten'],en:['Frame','Electrical system','Riding performance','Mechanical components','Other specifications']}[locale];
 const groups=titles.map(title=>({title,rows:[] as typeof rows}));
 for(const row of rows){const key=(row.code||row.label).toLowerCase();
 const i=/frame|weight|fold|dimension|车架|车重|重量|折叠|尺寸|rahmen|gewicht|falt/.test(key)?0:/motor|battery|controller|display|charger|电机|电池|控制器|仪表|充电|akku|lade/.test(key)?1:/range|speed|torque|续航|速度|扭矩|reichweite|geschwindigkeit|drehmoment/.test(key)?2:/brake|tyre|tire|gear|wheel|chain|刹车|轮胎|变速|链条|车轮|bremse|reifen|schaltung/.test(key)?3:4;groups[i].rows.push(row);}
 return groups.filter(g=>g.rows.length);
}

function isZeroPackageWeight(row: { code?: string; label: string; value: string }): boolean {
  const key = `${row.code || ''} ${row.label}`.toLowerCase();
  return /package_weight|verpackungsgewicht|包装重量/.test(key) && /^0([.,]0+)?(\s*(kg|g))?$/i.test(String(row.value).trim());
}
function coreSpecFamily(row: { code?: string; label: string }): string {
  const key = `${row.code || ''} ${row.label}`.toLowerCase();
  if (/battery|akku|batterie|电池/.test(key)) return 'battery';
  if (/range|reichweite|续航/.test(key)) return 'range';
  if (/motor|电机/.test(key)) return 'motor';
  if (/speed|geschwindigkeit|速度/.test(key)) return 'speed';
  if (/weight|gewicht|重量|车重/.test(key)) return 'weight';
  return row.code || row.label;
}
function dedupeCoreSpecs(rows: PerformanceSpec[]): PerformanceSpec[] {
  const seenFamilies = new Set<string>();
  const seenValues = new Set<string>();
  return rows.filter(row => {
    const family = coreSpecFamily(row);
    const value = String(row.value).trim().toLowerCase();
    if (seenFamilies.has(family) || seenValues.has(value)) return false;
    seenFamilies.add(family); seenValues.add(value); return true;
  }).map(row => coreSpecFamily(row) === 'battery'
    ? { ...row, value: String(row.value).replace(/^(\d+(?:[.,]\d+)?)\s*-?\s*Wh\s*-?\s*(Akku|Batterie|电池)$/i, '$1 Wh') }
    : row);
}
const CORE_SPEC_PRIORITY = ['range', 'battery_capacity', 'motor_power', 'top_speed', 'max_speed', 'weight', 'net_weight', 'wheel_size', 'battery_capacity_ah', 'charge_time', 'torque', 'range_pure_electric'];
function pickCoreSpecs(rows: { code?: string; label: string; value: string }[]): PerformanceSpec[] {
  const usable = rows.filter(row => row.code !== 'package_weight' && /^\d/.test(row.value.trim()) && !/^0([.,]0+)?\b/.test(row.value.trim()) && row.value.trim().length <= 14);
  const ranked = [...usable].sort((a, b) => {
    const rank = (row: { code?: string }) => { const i = CORE_SPEC_PRIORITY.indexOf(row.code || ''); return i < 0 ? CORE_SPEC_PRIORITY.length : i; };
    return rank(a) - rank(b);
  });
  const seen = new Set<string>();
  const deduped = ranked.filter(row => { const family = coreSpecFamily(row); if (seen.has(family) || seen.has(row.value)) return false; seen.add(family); seen.add(row.value); return true; });
  // 核心代码够 3 项就不再拉刹车盘等非核心参数凑数；不足才补位。
  const core = deduped.filter(row => CORE_SPEC_PRIORITY.includes(row.code || ''));
  const picked = (core.length >= 3 ? core : deduped).slice(0, 4);
  return picked.map(row => ({ code: row.code || row.label, label: row.label, value: row.value, unit: '' }));
}
