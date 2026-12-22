import type { Metadata } from 'next';
import Link from 'next/link';
import { CollectionCards } from '@/components/collection-cards';
import { CatalogCategoryNav } from '@/components/catalog-category-nav';
import { CmsBlocks } from '@/components/cms-blocks';
import { getCmsPage, getCmsProductTemplate, getProductTemplateReviewPreview, getProducts, siteUrl, type Locale } from '@/lib/alsvid-api';
import { UI } from '@/lib/ui-text';
import { ProductTemplateReviewConfirm } from '@/components/product-template-review-confirm';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const page=await getCmsPage(locale,'/e-bikes');
  return { title: page?.seo.title||page?.name||'E-Bikes',description:page?.seo.description, alternates: { canonical: `${siteUrl}/${locale}/e-bikes`, languages: { de: `${siteUrl}/de/e-bikes`, en: `${siteUrl}/en/e-bikes`, zh: `${siteUrl}/zh/e-bikes`, 'x-default': `${siteUrl}/de/e-bikes` } } };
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
  return <main className="container catalog">
    <p className="eyebrow">ALSVID / E-BIKES</p>
    <h1>{UI.catalogTitle[locale]}</h1>
    <CatalogCategoryNav locale={locale} categories={categories} activeCategory={active} accessories={true} services={true}/>
    <CmsBlocks blocks={(page?.blocks||[]).filter(block=>block.componentKey!=='faq'&&block.componentKey!=='productGallery')} locale={locale}/>
    <div id="ALSVID-L02" data-module-id="ALSVID-L02"><CollectionCards products={shown} locale={locale} initialSearch={q||''} comparisonConfig={catalogLayout?.comparison}/></div>
    <section id="ALSVID-L03" className="container" data-module-id="ALSVID-L03">
      <h2>{accessoriesCopy[locale].title}</h2>
      {accessories.length>0?<CollectionCards products={accessories} locale={locale} allowCompare={false} productType="part"/>:<p className="catalog-category-empty" role="status">{accessoriesCopy[locale].empty} <Link href={`/${locale}/accessories`}>{accessoriesCopy[locale].browse}</Link></p>}
    </section>
    <section id="ALSVID-L04" className="container listing-services" data-module-id="ALSVID-L04">
      <h2>{listingServicesCopy[locale].title}</h2>
      {services.length>0?<div className="listing-services__grid">{services.map(item=>{const fallback=serviceEntryCopy[locale][item.key];return <article key={item.key}><h3>{item.title||fallback.title}</h3><p>{item.description||fallback.description}</p><Link href={`/${locale}/${item.key==='test-ride'?'test-ride':'account/service'}`}>{item.buttonText||fallback.buttonText} →</Link></article>})}</div>:<p className="catalog-category-empty" role="status">{listingServicesCopy[locale].empty} <Link href={`/${locale}/services`}>{listingServicesCopy[locale].browse}</Link></p>}
    </section>
    <CmsBlocks blocks={(page?.blocks||[]).filter(block=>block.componentKey==='faq')} locale={locale}/>
    {categories.length > 0 && active >= 0 && !shown.length && <p className="catalog-category-empty">{locale === 'zh' ? '该分类下暂无已发布产品。' : locale==='de'?'Noch keine veröffentlichten Produkte in dieser Kategorie.':'No published products in this category yet.'}</p>}
    {reviewPreview && parent && <ProductTemplateReviewConfirm {...reviewPreview} parentOrigin={parent}/>}
  </main>;
}
