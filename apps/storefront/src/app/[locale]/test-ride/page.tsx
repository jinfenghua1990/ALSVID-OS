import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicTestRideSlots, localeLabels, type Locale, siteUrl } from '@/lib/alsvid-api';
import { TestRideBooking } from '@/components/test-ride-booking';
import { buildSocialMetadata, buildWebPageGraph, localeAlternates, serializeJsonLd } from '@/lib/seo';

const TEST_RIDE_COPY: Record<Locale, { title: string; description: string }> = {
  zh: {
    title: '预约试骑 · ALSVID 线下体验点',
    description: '在线预约附近的 ALSVID 碳纤维折叠电动自行车试骑时段，亲身体验轻量化折叠与电助力表现。',
  },
  de: {
    title: 'Probefahrt buchen · Standorte & Termine',
    description: 'Buchen Sie online eine Probefahrt mit einem faltbaren ALSVID Carbon-E-Bike an einem verfügbaren Standort in Ihrer Nähe.',
  },
  en: {
    title: 'Book a Test Ride · Locations & Slots',
    description: 'Schedule an online test ride for ALSVID lightweight carbon folding e-bikes at an authorized showroom or partner location.',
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
      <TestRideBooking locale={currentLocale} initialSlots={slots} initialSlotsAvailable={available} initialLocationId={initialLocationId}/>
    </main>
  );
}

// 依赖 searchParams（预览令牌/筛选/查询），保持动态渲染；数据层 fetch 仍走缓存。
export const dynamic = 'force-dynamic';
