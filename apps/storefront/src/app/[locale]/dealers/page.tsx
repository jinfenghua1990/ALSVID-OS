import type { Metadata } from 'next';
import { getCmsPage, getPublishedLegalPaths, localeLabels, type Locale, siteUrl } from '@/lib/alsvid-api';
import { buildSocialMetadata, buildWebPageGraph, localeAlternates, pageTitle, serializeJsonLd } from '@/lib/seo';
import { DealersView } from './dealers-view';

type Props = {
  params: Promise<{ locale: Locale }>;
};

const SEO_COPY: Record<Locale, { title: string; description: string }> = {
  zh: {
    title: '全球经销商合作 · 伙伴申请',
    description: '了解 ALSVID 全球经销商合作与区域伙伴申请；当前官网暂无可公开查询的授权网点。',
  },
  de: {
    title: 'Händlerpartnerschaft · Bewerbung',
    description: 'Informationen zur ALSVID Händlerpartnerschaft und Bewerbung als regionaler Partner; derzeit sind keine öffentlichen Standorte gelistet.',
  },
  en: {
    title: 'Dealer Partnership · Apply',
    description: 'Learn about ALSVID dealer partnerships and how to apply as a regional partner; no public locations are currently listed.',
  },
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const seo = SEO_COPY[locale] || SEO_COPY.de;
  const cmsPage = await getCmsPage(locale, '/dealers');
  const title = cmsPage?.seo.title ? pageTitle(cmsPage.seo.title, seo.title) : pageTitle(seo.title);
  const description = cmsPage?.seo.description?.trim() || seo.description;

  return {
    title,
    description,
    alternates: localeAlternates(siteUrl, locale, '/dealers'),
    ...buildSocialMetadata({ siteUrl, locale, path: '/dealers', title, description }),
  };
}

export default async function DealersPage({ params }: Props) {
  const { locale } = await params;
  const fallback = SEO_COPY[locale] || SEO_COPY.de;
  const cmsPage = await getCmsPage(locale, '/dealers');
  const seo = {
    title: cmsPage?.seo.title ? pageTitle(cmsPage.seo.title, fallback.title) : pageTitle(fallback.title),
    description: cmsPage?.seo.description?.trim() || fallback.description,
  };
  const configured = process.env.ALSVID_DEALER_PORTAL_URL?.trim() || '';
  let portalUrl = '';
  try {
    const url = new URL(configured);
    if ((url.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && url.protocol === 'http:')) && !url.username && !url.password) portalUrl = url.href;
  } catch { /* No public portal URL is configured. */ }
  const jsonLd = buildWebPageGraph({
    siteUrl,
    locale,
    path: '/dealers',
    name: seo.title,
    description: seo.description,
    homeLabel: localeLabels[locale].home,
    pageLabel: seo.title,
    type: 'ContactPage',
  });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <DealersView locale={locale} portalUrl={portalUrl} privacyPublished={(await getPublishedLegalPaths(locale)).includes('/legal/datenschutz')} />
    </>
  );
}
