import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ServicesView } from './services-view';
import { getCmsPage, getCmsProductTemplate, siteUrl, type Locale } from '@/lib/alsvid-api';
import { SERVICE_MODELS } from './services-models';

const TITLES: Record<Locale, string> = {
  zh: '服务与支持 · 产品资料与常见问题 · ALSVID',
  de: 'Service & Support · Produktinformationen & FAQ · ALSVID',
  en: 'Service & Support · Product Information & FAQ · ALSVID',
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
  return {
    title: TITLES[l],
    description: DESCRIPTIONS[l],
    alternates: {
      canonical: `${siteUrl}/${locale}/services`,
      languages: { de: `${siteUrl}/de/services`, en: `${siteUrl}/en/services`, zh: `${siteUrl}/zh/services`, 'x-default': `${siteUrl}/de/services` },
    },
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
  return <ServicesView locale={currentLocale} downloads={Object.fromEntries(downloads)} withdrawalPublished={withdrawalPublished} contactEmail={contactEmail} />;
}
