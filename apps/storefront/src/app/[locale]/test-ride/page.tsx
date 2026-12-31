import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicTestRideSlots, getPublishedLegalPaths, localeLabels, type Locale, siteUrl } from '@/lib/alsvid-api';
import { TestRideBooking } from '@/components/test-ride-booking';
import { buildSocialMetadata, buildWebPageGraph, localeAlternates, serializeJsonLd } from '@/lib/seo';

const TEST_RIDE_COPY: Record<Locale, { title: string; description: string }> = {
  zh: {
    title: '预约试骑 · 线下体验',
    description: '查看 ALSVID 碳纤维折叠电动自行车当前可预约的试骑场次；暂无场次时可先浏览车型与参数。',
  },
  de: {
    title: 'Probefahrt buchen · Standorte & Termine',
    description: 'Sehen Sie sich aktuell buchbare Probefahrten für faltbare ALSVID Carbon-E-Bikes an; ohne Termine finden Sie hier Modelle und technische Daten.',
  },
  en: {
    title: 'Book a Test Ride · Locations & Slots',
    description: 'See currently bookable test rides for ALSVID lightweight carbon folding e-bikes; when no slots are published, browse models and specifications instead.',
  },
};

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const meta = TEST_RIDE_COPY[locale] || TEST_RIDE_COPY.de;
  return {
    title: meta.title,
    description: meta.description,
    alternates: localeAlternates(siteUrl, locale, '/test-ride'),
    ...buildSocialMetadata({ siteUrl, locale, path: '/test-ride', title: meta.title, description: meta.description }),
  };
}

export default async function TestRidePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ locationId?: string | string[] }> }) {
  const { locale } = await params;
  if (!['de','en','zh'].includes(locale)) notFound();
  const currentLocale = locale as Locale;
  const selectedLocationId = (await searchParams).locationId;
  const initialLocationId = typeof selectedLocationId === 'string' ? selectedLocationId : '';
  const { slots, available } = await getPublicTestRideSlots();
  const meta = TEST_RIDE_COPY[currentLocale];
  const jsonLd = buildWebPageGraph({
    siteUrl,
    locale: currentLocale,
    path: '/test-ride',
    name: meta.title,
    description: meta.description,
    homeLabel: localeLabels[currentLocale].home,
    pageLabel: meta.title,
  });
  return (
    <main className="container content-page test-ride-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <TestRideBooking locale={currentLocale} initialSlots={slots} initialSlotsAvailable={available} initialLocationId={initialLocationId} privacyPublished={(await getPublishedLegalPaths(currentLocale)).includes('/legal/datenschutz')}/>
    </main>
  );
}

// 依赖 searchParams（预览令牌/筛选/查询），保持动态渲染；数据层 fetch 仍走缓存。
export const dynamic = 'force-dynamic';
