import { notFound, permanentRedirect } from 'next/navigation';
import type { Locale } from '@/lib/alsvid-api';

// 新版没有独立列表页：/[locale]/v2/e-bikes 308 回新版首页四款区，不再 404。
export default async function V2EBikesPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  permanentRedirect(`/${locale}/v2#v2-models`);
}
