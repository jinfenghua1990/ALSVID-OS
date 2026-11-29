import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FavoritesPanel } from '@/components/account/favorites';
import { NAV, pick } from '@/lib/account-text';
import { siteUrl, type Locale } from '@/lib/alsvid-api';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: pick(NAV.favorites, locale),
    alternates: {
      canonical: `${siteUrl}/${locale}/account/favorites`,
      languages: { de: `${siteUrl}/de/account/favorites`, en: `${siteUrl}/en/account/favorites`, zh: `${siteUrl}/zh/account/favorites`, 'x-default': `${siteUrl}/de/account/favorites` },
    },
    robots: { index: false, follow: false },
  };
}

export default async function AccountFavoritesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  return <FavoritesPanel locale={locale as Locale} />;
}
