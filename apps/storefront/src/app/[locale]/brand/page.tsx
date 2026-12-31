import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BrandTechSection, BrandView } from './brand-view';
import { CmsBlocks } from '@/components/cms-blocks';
import { CmsHomeReviewConfirm } from '@/components/cms-home-review-confirm';
import { getCmsContentReviewPreview, getCmsPage, localeLabels, siteUrl, type Locale } from '@/lib/alsvid-api';
import { buildSocialMetadata, buildWebPageGraph, localeAlternates, pageTitle, serializeJsonLd } from '@/lib/seo';

const TITLES: Record<Locale, string> = {
  zh: '品牌形象与品牌故事',
  de: 'Markenwelt & Geschichte',
  en: 'Brand Story & Philosophy',
};

const DESCRIPTIONS: Record<Locale, string> = {
  zh: '了解 ALSVID 品牌理念、设计方向与日常出行方式。',
  de: 'Entdecken Sie die Marke ALSVID, ihre Designrichtung und Elektrofahrräder für den Alltag.',
  en: 'Discover the ALSVID brand, its design direction, and electric bikes for everyday journeys.',
};

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ cmsReviewToken?: string; parent?: string; device?: string }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) return {};
  const l = locale as Locale;
  if ((await searchParams).cmsReviewToken) return { title: TITLES[l], robots: { index: false, follow: false, nocache: true } };
  const page = await getCmsPage(l, '/brand');
  const title = page ? pageTitle(page.seo.title, page.name || TITLES[l]) : TITLES[l];
  const description = page?.seo.description || DESCRIPTIONS[l];
  return {
    title,
    description,
    alternates: localeAlternates(siteUrl, l, '/brand'),
    ...buildSocialMetadata({ siteUrl, locale: l, path: '/brand', title, description }),
  };
}

export default async function BrandPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  const lang = locale as Locale;
  const query = await searchParams;
  const review = query.cmsReviewToken ? await getCmsContentReviewPreview(lang, query.cmsReviewToken) : null;
  if (query.cmsReviewToken && !review) return <main className="container"><h1>页面草稿预览不可用</h1><p>预览凭证无效、已过期，或草稿已更新。请回到装修工作台重新开始审核。</p></main>;
  const page = review?.page || await getCmsPage(lang, '/brand');
  const jsonLd = buildWebPageGraph({
    siteUrl,
    locale: lang,
    path: '/brand',
    name: page ? pageTitle(page.seo.title, page.name || TITLES[lang]) : TITLES[lang],
    description: page?.seo.description || DESCRIPTIONS[lang],
    homeLabel: localeLabels[lang].home,
    pageLabel: TITLES[lang],
    type: 'AboutPage',
  });
  if (page) {
    return (
      <main className="brand-page">
        {!review && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />}
        {/* CMS 版品牌页无 design/tech 锚点：features 区挂 design，页尾补既有 B04 技术区挂 tech；草稿预览不补，保持所见即草稿。 */}
        <CmsBlocks blocks={page.blocks} locale={lang} priorityFirst sectionAnchors={review ? undefined : { features: 'design' }}/>
        {!review && <BrandTechSection locale={lang} />}
        {review && <CmsHomeReviewConfirm receipt={review.receipt} session={review.session} locale={lang} device={query.device === 'mobile' ? 'mobile' : 'desktop'} draft={review.draft} parentOrigin={query.parent || ''}/>}
      </main>
    );
  }
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <BrandView locale={locale as Locale} />
    </>
  );
}

// 依赖 searchParams（预览令牌/筛选/查询），保持动态渲染；数据层 fetch 仍走缓存。
export const dynamic = 'force-dynamic';
