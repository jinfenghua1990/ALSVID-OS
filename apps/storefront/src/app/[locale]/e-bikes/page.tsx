import type { Metadata } from 'next';
import Link from 'next/link';
import { CollectionCards } from '@/components/collection-cards';
import { ModelComparison } from '@/components/model-comparison';
import { CatalogCategoryNav } from '@/components/catalog-category-nav';
import { CmsBlocks } from '@/components/cms-blocks';
import { absoluteApiUrl, getCmsPage, getCmsProductTemplate, getProductTemplateReviewPreview, getProducts, localeLabels, siteUrl, type Locale } from '@/lib/alsvid-api';
import { UI } from '@/lib/ui-text';
import { ProductTemplateReviewConfirm } from '@/components/product-template-review-confirm';
import { buildCollectionPageGraph, buildFaqNode, buildSocialMetadata, localeAlternates, pageTitle, serializeJsonLd } from '@/lib/seo';

const CATALOG_META: Record<Locale, { title: string; description: string }> = {
  de: {
    title: 'Carbon E-Bike Falträder · Modelle vergleichen',
    description: 'Alle faltbaren Carbon-E-Bikes von ALSVID im Überblick: A1, A1 Ultra, L1 und L1 Pro vergleichen, technische Daten prüfen und konfigurieren.',
  },
  en: {
    title: 'Carbon Folding E-Bikes · Compare Models',
    description: 'Explore all ALSVID lightweight carbon folding e-bikes: compare A1, A1 Ultra, L1, and L1 Pro specs, weight, motor options, and prices.',
  },
  zh: {
    title: '碳纤维折叠电动自行车 · 车型全览与对比',
    description: '浏览 ALSVID 全系轻量碳纤维折叠电助力自行车：对比 A1、A1 Ultra、L1 与 L1 Pro 规格、电机与价格。',
  },
};

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const page = await getCmsPage(locale, '/e-bikes');
  const fallback = CATALOG_META[locale];
  const title = page?.seo.title ? pageTitle(page.seo.title, fallback.title) : fallback.title;
  const description = page?.seo.description?.trim() || fallback.description;
  return {
    title,
    description,
    alternates: localeAlternates(siteUrl, locale, '/e-bikes'),
    ...buildSocialMetadata({ siteUrl, locale, path: '/e-bikes', title, description }),
  };
}

const accessoriesCopy={
  zh:{title:'配件与增值服务',empty:'暂无已发布的配件商品。',browse:'浏览全部配件 →'},
  en:{title:'Accessories and services',empty:'No accessories have been published yet.',browse:'Browse all accessories →'},
  de:{title:'Zubehör und Services',empty:'Derzeit sind keine Zubehörartikel veröffentlicht.',browse:'Alle Zubehörartikel ansehen →'},
} as const;
const listingServicesCopy={
  zh:{title:'服务与支持',empty:'暂无已发布的服务入口。',browse:'查看服务与支持 →'},
  en:{title:'Service and support',empty:'No service entries have been published yet.',browse:'View service and support →'},
  de:{title:'Service und Support',empty:'Derzeit sind keine Serviceangebote veröffentlicht.',browse:'Service und Support ansehen →'},
} as const;
const serviceEntryCopy={
  zh:{'test-ride':{title:'预约试骑',description:'查找可预约的试骑地点。',buttonText:'查找地点'},service:{title:'维修与服务申请',description:'登录后提交车辆服务申请并跟进处理状态。',buttonText:'进入服务中心'}},
  en:{'test-ride':{title:'Book a test ride',description:'Find a location offering test rides.',buttonText:'Find a location'},service:{title:'Repair and service',description:'Sign in to request vehicle service and track its status.',buttonText:'Open service center'}},
  de:{'test-ride':{title:'Probefahrt buchen',description:'Finden Sie einen Standort für Probefahrten.',buttonText:'Standort finden'},service:{title:'Reparatur und Service',description:'Melden Sie sich an, um Service anzufragen und den Status zu verfolgen.',buttonText:'Servicebereich öffnen'}},
} as const;

export default async function EbikeListing({ params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<{ cat?: string;q?:string;reviewToken?:string;parent?:string }> }) {
  const { locale } = await params;
  const { cat,q,reviewToken,parent } = await searchParams;
  const page=await getCmsPage(locale,'/e-bikes');
  // 版式来自「店铺装修-产品」的 catalogLayout：分类导航 + 按销量自动展示；未装修时维持系统默认渲染。
  const reviewPreview = reviewToken && parent ? await getProductTemplateReviewPreview(locale, '', reviewToken) : null;
  const template = reviewPreview?.template ?? await getCmsProductTemplate(locale);
  const catalogLayout = template?.catalogLayout || null;
  const allProducts = await getProducts(locale, catalogLayout?.sort === 'sales' ? 'sales' : undefined);
  const products = allProducts.filter(product => product.kind === 'vehicle');
  const accessories = allProducts.filter(product => product.kind === 'part' && catalogLayout?.partProductIds?.includes(product.productId));
  const services = (catalogLayout?.services || []).filter(item => item.enabled);
  const categories = (catalogLayout?.categories || []).filter(category => category.productIds.length);
  const activeIndex = Number(cat);
  const active = Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex < categories.length ? activeIndex : -1;
  const shown = active >= 0 ? products.filter(product => categories[active].productIds.includes(product.productId)) : products;
  const fallbackMeta = CATALOG_META[locale];
  const catalogJsonLd = buildCollectionPageGraph({
    siteUrl,
    locale,
    path: '/e-bikes',
    name: page?.seo.title ? pageTitle(page.seo.title, fallbackMeta.title) : fallbackMeta.title,
    description: page?.seo.description?.trim() || fallbackMeta.description,
    homeLabel: localeLabels[locale].home,
    sectionLabel: UI.catalogTitle[locale],
    items: products.map(item => ({
      name: item.title,
      url: `${siteUrl}/${locale}/e-bikes/${encodeURIComponent(item.slug)}`,
      ...(item.images[0]?.url ? { image: absoluteApiUrl(item.images[0].url) } : {}),
    })),
  });
  const faqItems = (page?.blocks || [])
    .filter(block => block.componentKey === 'faq' && block.visible !== false)
    .flatMap(block => ((block.props as { items?: { question?: string; answer?: string }[] } | undefined)?.items || []))
    .map(item => ({ question: String(item.question || ''), answer: String(item.answer || '') }));
  const faqNode = buildFaqNode(faqItems);
  const structuredData = faqNode
    ? { ...catalogJsonLd, '@graph': [...catalogJsonLd['@graph'], { ...faqNode, '@id': `${siteUrl}/${locale}/e-bikes#faq`, inLanguage: locale }] }
    : catalogJsonLd;
  return <main className="container catalog">
    {!reviewPreview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }} />}
    <p className="eyebrow catalog-eyebrow">ALSVID / E-BIKES</p>
    <h1>{UI.catalogTitle[locale]}</h1>
    <CatalogCategoryNav locale={locale} categories={categories} activeCategory={active} accessories={accessories.length>0} services={services.length>0}/>
    <CmsBlocks blocks={(page?.blocks||[]).filter(block=>block.componentKey!=='faq'&&block.componentKey!=='productGallery')} locale={locale} allowPrimaryHeading={false}/>
    {products.length>=2&&<p className="model-comparison-entry"><a href="#model-comparison">{locale==='de'?'Alle Modelle im Vergleich ansehen':locale==='en'?'Compare all models':'查看四款车型参数对比'} ↓</a></p>}
    <div id="ALSVID-L02" data-module-id="ALSVID-L02"><CollectionCards products={shown} locale={locale} initialSearch={q||''} comparisonConfig={catalogLayout?.comparison}/></div>
    <ModelComparison products={products} locale={locale}/>
    {accessories.length>0&&<section id="ALSVID-L03" className="container" data-module-id="ALSVID-L03">
      <h2>{accessoriesCopy[locale].title}</h2>
      <CollectionCards products={accessories} locale={locale} allowCompare={false} productType="part"/>
    </section>}
    {services.length>0&&<section id="ALSVID-L04" className="container listing-services" data-module-id="ALSVID-L04">
      <h2>{listingServicesCopy[locale].title}</h2>
      <div className="listing-services__grid">{services.map(item=>{const fallback=serviceEntryCopy[locale][item.key];return <article key={item.key}><h3>{item.title||fallback.title}</h3><p>{item.description||fallback.description}</p><Link href={`/${locale}/${item.key==='test-ride'?'test-ride':'account/service'}`}>{item.buttonText||fallback.buttonText} →</Link></article>})}</div>
    </section>}
    <CmsBlocks blocks={(page?.blocks||[]).filter(block=>block.componentKey==='faq')} locale={locale} allowPrimaryHeading={false}/>
    {categories.length > 0 && active >= 0 && !shown.length && <p className="catalog-category-empty">{locale === 'zh' ? '该分类下暂无已发布产品。' : locale==='de'?'Noch keine veröffentlichten Produkte in dieser Kategorie.':'No published products in this category yet.'}</p>}
    {reviewPreview && parent && <ProductTemplateReviewConfirm {...reviewPreview} parentOrigin={parent}/>}
  </main>;
}

// 依赖 searchParams（预览令牌/筛选/查询），保持动态渲染；数据层 fetch 仍走缓存。
export const dynamic = 'force-dynamic';
