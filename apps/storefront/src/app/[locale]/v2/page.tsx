import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProducts, siteUrl, type Locale } from '@/lib/alsvid-api';
import { V2Home } from '@/components/v2/v2-home';

// 全新设计版首页（与原版 /[locale] 并存，原版路由不变）。
// 设计预览期不进搜索引擎，canonical 指回原版首页，避免重复收录；
// 正式切换时再改 canonical 与 sitemap。
export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  return {
    title: 'ALSVID · Neues Design',
    robots: { index: false, follow: false },
    alternates: { canonical: `${siteUrl}/${locale}` },
  };
}

export default async function V2HomePage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  const vehicles = await getProducts(locale, undefined, 'vehicle');
  return <V2Home locale={locale} vehicles={vehicles} />;
}

export const dynamic = 'force-dynamic';
