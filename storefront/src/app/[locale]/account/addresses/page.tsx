import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AddressesPanel } from '@/components/account/addresses';
import { NAV, pick } from '@/lib/account-text';
import { siteUrl, type Locale } from '@/lib/alsvid-api';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: pick(NAV.addresses, locale),
    alternates: {
      canonical: `${siteUrl}/${locale}/account/addresses`,
      languages: { de: `${siteUrl}/de/account/addresses`, en: `${siteUrl}/en/account/addresses`, zh: `${siteUrl}/zh/account/addresses`, 'x-default': `${siteUrl}/de/account/addresses` },
    },
    robots: { index: false, follow: false },
  };
}

export default async function AccountAddressesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  return <AddressesPanel locale={locale as Locale} />;
}
