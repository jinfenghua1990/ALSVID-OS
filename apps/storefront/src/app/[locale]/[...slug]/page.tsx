import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CmsBlocks } from '@/components/cms-blocks';
import { getCmsContentReviewPreview, getCmsPage, getCmsPageResult, getCmsSitemap, localeLabels, type Locale, siteUrl } from '@/lib/alsvid-api';
import { buildSocialMetadata, buildWebPageGraph, localeAlternates, pageTitle, serializeJsonLd } from '@/lib/seo';
import { CmsHomeReviewConfirm } from '@/components/cms-home-review-confirm';

type Props = { params: Promise<{ locale: Locale; slug: string[] }>; searchParams: Promise<{ cmsReviewToken?: string; parent?: string; device?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const pagePath = `/${slug.join('/')}`;
  const [page, sitemapPages] = await Promise.all([getCmsPage(locale, pagePath), getCmsSitemap()]);
  if (!page) return { title: locale === 'de' ? 'Seite nicht gefunden' : locale === 'zh' ? '页面不存在' : 'Page not found', robots: { index: false, follow: false } };
  const suffix = `/${slug.map(encodeURIComponent).join('/')}`;
  const title = pageTitle(page.seo.title, page.name);
  return {
    title,
    description: page.seo.description?.trim() || `${title} – ALSVID`,
    // hreflang 与 sitemap 同口径：仅包含该路径实际已发布的语言，避免指向 404 的 alternate。
    alternates: localeAlternates(siteUrl, locale, suffix, [locale, ...sitemapPages.filter((item) => item.path === pagePath).map((item) => item.locale)]),
    ...buildSocialMetadata({ siteUrl, locale, path: suffix, title, description: page.seo.description?.trim() || `${title} – ALSVID` }),
  };
}

export default async function CmsPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const query = await searchParams;
  const review = query.cmsReviewToken ? await getCmsContentReviewPreview(locale, query.cmsReviewToken) : null;
  if (query.cmsReviewToken && !review) return <main className="container"><h1>页面草稿预览不可用</h1><p>预览凭证无效、已过期，或草稿已更新。请回到装修工作台重新开始审核。</p></main>;
  const pageResult = review?.page ? null : await getCmsPageResult(locale, `/${slug.join('/')}`);
  const page = review?.page || pageResult?.data;
  if (!page && pageResult && !pageResult.available) throw new Error('Page data temporarily unavailable');
  if (!page) notFound();
  const title = pageTitle(page.seo.title, page.name);
  const jsonLd = buildWebPageGraph({
    siteUrl, locale, path: `/${slug.map(encodeURIComponent).join('/')}`,
    name: title, description: page.seo.description?.trim() || `${title} – ALSVID`,
    homeLabel: localeLabels[locale].home, pageLabel: title,
  });
  return <main>{!review && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />}<CmsBlocks blocks={page.blocks} locale={locale} priorityFirst/>{review&&<CmsHomeReviewConfirm receipt={review.receipt} session={review.session} locale={locale} device={query.device==='mobile'?'mobile':'desktop'} draft={review.draft} parentOrigin={query.parent||''}/>}</main>;
}

// 依赖 searchParams（预览令牌/筛选/查询），保持动态渲染；数据层 fetch 仍走缓存。
export const dynamic = 'force-dynamic';
