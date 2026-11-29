import { redirect } from 'next/navigation';

export default async function LegacyAccessoryPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  redirect(`/${locale}/products/${encodeURIComponent(slug)}`);
}
