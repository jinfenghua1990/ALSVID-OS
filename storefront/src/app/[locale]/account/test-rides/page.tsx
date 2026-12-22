import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TestRideAppointments } from '@/components/account/test-rides';
import { NAV, pick } from '@/lib/account-text';
import { siteUrl, type Locale } from '@/lib/alsvid-api';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: pick(NAV.testRides, locale),
    alternates: {
      canonical: `${siteUrl}/${locale}/account/test-rides`,
      languages: { de: `${siteUrl}/de/account/test-rides`, en: `${siteUrl}/en/account/test-rides`, zh: `${siteUrl}/zh/account/test-rides`, 'x-default': `${siteUrl}/de/account/test-rides` },
    },
    robots: { index: false, follow: false },
  };
}

export default async function AccountTestRidesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  return <TestRideAppointments locale={locale as Locale} />;
}
