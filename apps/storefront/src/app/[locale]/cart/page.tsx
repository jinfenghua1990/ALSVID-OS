import type { Metadata } from 'next';
import { isShellReviewVisualOnly } from '@/lib/shell-review-context';
import { notFound } from 'next/navigation';
import { CartPage } from '@/components/cart-actions';
import { siteUrl, type Locale } from '@/lib/alsvid-api';

const CART_TITLES: Record<Locale, string> = {
  de: 'Ihre Anfrage',
  en: 'Your Request',
  zh: '询价袋',
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const lang: Locale = ['de', 'en', 'zh'].includes(locale) ? (locale as Locale) : 'de';
  return {
    title: CART_TITLES[lang],
    robots: { index: false, follow: false, nocache: true },
    alternates: { canonical: `${siteUrl}/${lang}/cart` },
  };
}

export default async function CartRoute({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ step?: string; order?: string }> }) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  const { step, order } = await searchParams;
  const orderId=typeof order==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(order)?order.toLowerCase():undefined;
  return <CartPage key={orderId||'cart'} locale={locale as Locale} visualOnly={isShellReviewVisualOnly()} initialStep={step==='checkout'?2:1} initialOrderId={orderId} />;
}

// 依赖 searchParams（预览令牌/筛选/查询），保持动态渲染；数据层 fetch 仍走缓存。
export const dynamic = 'force-dynamic';
