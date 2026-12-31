import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { searchCmsPage, searchCmsSitemap, searchProducts, type CatalogProduct, type Locale } from '@/lib/alsvid-api';
import { publicApiUrl } from '@/lib/alsvid-api';
import { normalizeSiteSearchQuery, siteSearchBatches, siteSearchExcerpt, siteSearchRows, siteSearchTextValues } from '@/lib/site-search';

const copy = {
  zh: { title: '全站搜索', placeholder: '搜索商品与内容', submit: '搜索', products: '商品', pages: '内容', empty: '没有找到匹配结果。', emptyHint: '请检查拼写，或换一个更短的关键词试试。', clear: '清除搜索', browseBikes: '浏览整车', browseAccessories: '浏览配件', hint: '输入车型、配件或服务关键词开始搜索。', unavailable: '部分搜索结果暂时无法获取，请稍后重试。', product: '查看商品', page: '查看内容' },
  en: { title: 'Search the site', placeholder: 'Search products and content', submit: 'Search', products: 'Products', pages: 'Content', empty: 'No matching results found.', emptyHint: 'Check the spelling, or try a shorter keyword.', clear: 'Clear search', browseBikes: 'Explore E-Bikes', browseAccessories: 'Browse accessories', hint: 'Search by model, accessory or service keyword.', unavailable: 'Some search results are temporarily unavailable. Please try again later.', product: 'View product', page: 'View page' },
  de: { title: 'Website durchsuchen', placeholder: 'Produkte und Inhalte suchen', submit: 'Suchen', products: 'Produkte', pages: 'Inhalte', empty: 'Keine passenden Ergebnisse gefunden.', emptyHint: 'Bitte prüfen Sie die Schreibweise oder versuchen Sie ein kürzeres Stichwort.', clear: 'Suche zurücksetzen', browseBikes: 'E-Bikes ansehen', browseAccessories: 'Zubehör ansehen', hint: 'Suchen Sie nach Modell, Zubehör oder Service-Stichworten.', unavailable: 'Einige Suchergebnisse sind vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut.', product: 'Produkt ansehen', page: 'Seite ansehen' },
} as const;

type SearchPage = { path: string; title: string; excerpt: string };

async function findPages(locale: Locale, query: string): Promise<{ pages: SearchPage[]; available: boolean }> {
  if (!query) return { pages: [], available: true };
  const sitemap = await searchCmsSitemap();
  if (!sitemap.available || !sitemap.data) return { pages: [], available: false };
  const rows = siteSearchRows(sitemap.data, locale);
  const pages = [];
  let available = true;
  for (const batch of siteSearchBatches(rows)) {
    const results = await Promise.all(batch.map(async row => ({ row, result: await searchCmsPage(locale, row.path) })));
    available &&= results.every(({ result }) => result.available);
    pages.push(...results.map(({ row, result }) => ({ row, page: result.data })));
  }
  const needle = query.toLocaleLowerCase(locale);
  return { pages: pages.flatMap(({ row, page }) => {
    if (!page) return [];
    const strings = [page.name, page.seo.title || '', page.seo.description || '', ...page.blocks.filter(block => block.visible !== false).flatMap(block => [...siteSearchTextValues(block.props), ...siteSearchTextValues(block.data)])];
    const matches = strings.filter(value => value.toLocaleLowerCase(locale).includes(needle));
    if (!matches.length) return [];
    return [{ path: row.path, title: page.seo.title || page.name, excerpt: siteSearchExcerpt(matches, query) }];
  }), available };
}

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: copy[locale].title, robots: { index: false, follow: true } };
}

export default async function SearchPageView({ params, searchParams }: { params: Promise<{ locale: Locale }>; searchParams: Promise<{ q?: string | string[] }> }) {
  const { locale } = await params;
  const { q } = await searchParams;
  const query = normalizeSiteSearchQuery(q);
  const t = copy[locale];
  const [productSearch, pageSearch] = query ? await Promise.all([searchProducts(locale, query), findPages(locale, query)]) : [{ data: { items: [] as CatalogProduct[], hasMore: false }, available: true }, { pages: [], available: true }];
  const productResult = productSearch.data;
  const pages = pageSearch.pages;
  const available = productSearch.available && pageSearch.available;
  return <main className="container catalog site-search flow-page">
    <p className="eyebrow flow-eyebrow">ALSVID / SEARCH</p>
    <h1>{t.title}</h1>
    <form action={`/${locale}/search`} method="get" className="collection-filters search-bar" role="search">
      <input type="search" name="q" maxLength={120} defaultValue={query} placeholder={t.placeholder} aria-label={t.placeholder} autoComplete="off" enterKeyHint="search"/>
      <button type="submit">{t.submit}</button>
      {query ? <Link className="cart-view-link" href={`/${locale}/search`}>{t.clear}</Link> : null}
    </form>
    {!query ? <section className="cart-notice search-empty"><p>{t.hint}</p><p><Link className="button" href={`/${locale}/e-bikes`}>{t.browseBikes}</Link>{' '}<Link className="cart-view-link" href={`/${locale}/accessories`}>{t.browseAccessories}</Link></p></section> : null}
    {query && available && !productResult?.items.length && !pages.length ? <section className="cart-notice search-empty" role="status"><p><strong>{t.empty}</strong></p><p>{t.emptyHint}</p><p><Link className="button" href={`/${locale}/e-bikes`}>{t.browseBikes}</Link>{' '}<Link className="cart-view-link" href={`/${locale}/search`}>{t.clear}</Link></p></section> : null}
    {query && (productResult?.items.length || pages.length || !available) ? <>
      {productResult?.items.length ? <section className="search-results" aria-labelledby="search-products-heading">
        <h2 id="search-products-heading">{t.products} ({productResult.items.length}{productResult.hasMore ? '+' : ''})</h2>
        <div className="collection-grid">{productResult.items.map(product => <SearchProduct key={product.productId} product={product} locale={locale} label={t.product}/>)}</div>
      </section> : null}
      {pages.length ? <section className="search-results" aria-labelledby="search-pages-heading">
        <h2 id="search-pages-heading">{t.pages} ({pages.length})</h2>
        <ul className="site-search-pages">{pages.map(page => <li key={page.path}><h3><Link href={`/${locale}${page.path}`}>{page.title}</Link></h3><p>{page.excerpt}</p></li>)}</ul>
      </section> : null}
      {!available ? <p role="status">{t.unavailable}</p> : null}
    </> : null}
  </main>;
}

function SearchProduct({ product, locale, label }: { product: CatalogProduct; locale: Locale; label: string }) {
  const href = `/${locale}${product.kind === 'part' ? '/products/' : '/e-bikes/'}${encodeURIComponent(product.slug)}`;
  const image = product.images[0]?.url;
  return <article className="collection-card search-card"><Link href={href}>{image ? <Image src={publicApiUrl(image)} alt={product.title} width={900} height={760} sizes="(max-width:720px) 90vw, 33vw"/> : null}<h3>{product.title}</h3></Link><p>{product.description.slice(0, 180)}</p><Link className="search-card__cta" href={href}>{label} →</Link></article>;
}
