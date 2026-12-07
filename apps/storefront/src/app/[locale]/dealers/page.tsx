import type { Metadata } from 'next';
import { getCmsPage, localeLabels, type Locale, siteUrl } from '@/lib/alsvid-api';
import { buildSocialMetadata, buildWebPageGraph, localeAlternates, pageTitle, serializeJsonLd } from '@/lib/seo';
import { DealersView } from './dealers-view';

type Props = {
  params: Promise<{ locale: Locale }>;
};

const SEO_COPY: Record<Locale, { title: string; description: string }> = {
  zh: {
    title: '全球经销商与服务中心 · 商业合作',
    description: '查找附近的 ALSVID 官方授权体验店与服务中心，或了解如何在您的区域成为官方合作伙伴。',
  },
  de: {
    title: 'Händlernetzwerk & Showrooms · Partnerschaft',
    description: 'Finden Sie einen autorisierten ALSVID Showroom in Ihrer Nähe oder werden Sie exklusiver Partner in Ihrer Region.',
  },
  en: {
    title: 'Global Dealer Network & Showrooms · Partnership',
    description: 'Find an authorized ALSVID showroom and service partner near you, or explore opportunities to partner with us.',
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
  const seo = SEO_COPY[locale] || SEO_COPY.de;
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
      <DealersView locale={locale} portalUrl={portalUrl} />
    </>
  );
}
