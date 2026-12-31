import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CmsBlocks } from '@/components/cms-blocks';
import { getCmsContentReviewPreview, getCmsPage, type Locale, siteUrl } from '@/lib/alsvid-api';
import { buildSocialMetadata, pageTitle } from '@/lib/seo';
import { CmsHomeReviewConfirm } from '@/components/cms-home-review-confirm';

type Props = { params: Promise<{ locale: Locale; slug: string[] }>; searchParams: Promise<{ cmsReviewToken?: string; parent?: string; device?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const page = await getCmsPage(locale, `/${slug.join('/')}`);
  if (!page) return { title: locale === 'de' ? 'Seite nicht gefunden' : locale === 'zh' ? '页面不存在' : 'Page not found', robots: { index: false, follow: false } };
  const suffix = `/${slug.map(encodeURIComponent).join('/')}`;
  const path = `/${locale}${suffix}`;
  const title = pageTitle(page.seo.title, page.name);
  return {
    title,
    description: page.seo.description,
    alternates: { canonical: `${siteUrl}${path}` },
    ...buildSocialMetadata({ siteUrl, locale, path: suffix, title, description: page.seo.description }),
  };
}

export default async function CmsPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const query = await searchParams;
  const review = query.cmsReviewToken ? await getCmsContentReviewPreview(locale, query.cmsReviewToken) : null;
  if (query.cmsReviewToken && !review) return <main className="container"><h1>页面草稿预览不可用</h1><p>预览凭证无效、已过期，或草稿已更新。请回到装修工作台重新开始审核。</p></main>;
  const page = review?.page || await getCmsPage(locale, `/${slug.join('/')}`);
  if (!page) notFound();
  return <main><CmsBlocks blocks={page.blocks} locale={locale} priorityFirst/>{review&&<CmsHomeReviewConfirm receipt={review.receipt} session={review.session} locale={locale} device={query.device==='mobile'?'mobile':'desktop'} draft={review.draft} parentOrigin={query.parent||''}/>}</main>;
}
