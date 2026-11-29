import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NotificationsPanel } from '@/components/account/notifications';
import { NAV, pick } from '@/lib/account-text';
import { siteUrl, type Locale } from '@/lib/alsvid-api';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: pick(NAV.notifications, locale),
    alternates: {
      canonical: `${siteUrl}/${locale}/account/notifications`,
      languages: { de: `${siteUrl}/de/account/notifications`, en: `${siteUrl}/en/account/notifications`, zh: `${siteUrl}/zh/account/notifications`, 'x-default': `${siteUrl}/de/account/notifications` },
    },
    robots: { index: false, follow: false },
  };
}

export default async function AccountNotificationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  return <NotificationsPanel locale={locale as Locale} />;
}
