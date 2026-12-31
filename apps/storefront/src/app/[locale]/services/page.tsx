import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ServicesView } from './services-view';
import { getCmsPage, getCmsProductTemplate, localeLabels, siteUrl, type Locale } from '@/lib/alsvid-api';
import { SERVICE_MODELS } from './services-models';
import { SERVICE_FAQS } from './services-faq';
import { buildSocialMetadata, buildWebPageGraph, localeAlternates, pageTitle, serializeJsonLd } from '@/lib/seo';

const TITLES: Record<Locale, string> = {
  zh: '服务与支持 · 产品资料与常见问题',
  de: 'Service & Support · Produktinformationen & FAQ',
  en: 'Service & Support · Product Information & FAQ',
};

const DESCRIPTIONS: Record<Locale, string> = {
  zh: '查看 ALSVID 已发布的产品资料、服务说明、常见问题与当前可用的联系入口。',
  de: 'Veröffentlichte Produktinformationen, Servicehinweise, häufige Fragen und verfügbare Kontaktmöglichkeiten für ALSVID.',
  en: 'Published product information, service guidance, frequently asked questions, and available contact options for ALSVID.',
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) return {};
  const l = locale as Locale;
  const title = pageTitle(TITLES[l]);
  return {
    title,
    description: DESCRIPTIONS[l],
    alternates: localeAlternates(siteUrl, l, '/services'),
    ...buildSocialMetadata({ siteUrl, locale: l, path: '/services', title, description: DESCRIPTIONS[l] }),
  };
}

export default async function ServicesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  const currentLocale = locale as Locale;
  const [downloads, withdrawalPage] = await Promise.all([
    Promise.all(SERVICE_MODELS.map(async model => [model.slug, (await getCmsProductTemplate(currentLocale, model.slug))?.downloads || []] as const)),
    getCmsPage(currentLocale, '/legal/widerrufsbelehrung'),
  ]);
  const withdrawalPublished = !!withdrawalPage && !/\{\{TODO_[A-Z_]+\}\}/i.test(JSON.stringify(withdrawalPage));
  const configuredEmail = process.env.ALSVID_SERVICE_EMAIL?.trim() || '';
  const contactEmail = /^[^\s@?#<>]+@[^\s@?#<>]+\.[^\s@?#<>]+$/.test(configuredEmail) ? configuredEmail : '';
  const jsonLd = buildWebPageGraph({
    siteUrl,
    locale: currentLocale,
    path: '/services',
    name: TITLES[currentLocale],
    description: DESCRIPTIONS[currentLocale],
    homeLabel: localeLabels[currentLocale].home,
    pageLabel: TITLES[currentLocale],
    faqItems: SERVICE_FAQS[currentLocale].map((item) => ({ question: item.q, answer: item.a })),
  });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <ServicesView locale={currentLocale} downloads={Object.fromEntries(downloads)} withdrawalPublished={withdrawalPublished} contactEmail={contactEmail} />
    </>
  );
}
