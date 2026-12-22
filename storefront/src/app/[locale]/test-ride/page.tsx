import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicTestRideSlots, type Locale, siteUrl } from '@/lib/alsvid-api';
import { TestRideBooking } from '@/components/test-ride-booking';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const title = { zh: '试骑预约', en: 'Test ride', de: 'Probefahrt' }[locale];
  return { title, alternates: { canonical: `${siteUrl}/${locale}/test-ride`, languages: { de: `${siteUrl}/de/test-ride`, en: `${siteUrl}/en/test-ride`, zh: `${siteUrl}/zh/test-ride`, 'x-default': `${siteUrl}/de/test-ride` } } };
}

export default async function TestRidePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ locationId?: string | string[] }> }) {
  const { locale } = await params;
  if (!['de','en','zh'].includes(locale)) notFound();
  const selectedLocationId = (await searchParams).locationId;
  const initialLocationId = typeof selectedLocationId === 'string' ? selectedLocationId : '';
  const { slots, available } = await getPublicTestRideSlots();
  return <main className="container content-page"><TestRideBooking locale={locale as Locale} initialSlots={slots} initialSlotsAvailable={available} initialLocationId={initialLocationId}/></main>;
}
