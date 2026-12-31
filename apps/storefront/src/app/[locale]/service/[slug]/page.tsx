import { permanentRedirect } from 'next/navigation';

export default async function LegacyServicePage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale } = await params;
  permanentRedirect(`/${locale}/services`);
}

// 按需 ISR：首访生成后缓存（构建期无后端，不预渲染）。
export function generateStaticParams() { return []; }
