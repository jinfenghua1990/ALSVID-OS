import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import '../globals.css';
import { type Locale } from '@/lib/alsvid-api';
import { SiteShellFrame } from '@/components/site-shell-frame';
import { RootHtml, rootMetadata, rootViewport } from '@/components/root-html';

// 本布局即根布局：<html lang> 取路由参数，三语可静态生成。
// Do not set robots index:true at the layout level so notFound() / noindex routes
// never emit conflicting robots meta directives in SSR HTML.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return rootMetadata(locale);
}
export const viewport = rootViewport;

// 返回空数组 = 按需 ISR：构建期不预渲染（构建环境没有后端，预渲染只会烘焙空数据），
// 首个访客请求时生成并缓存，后续走静态 HTML + fetch revalidate 刷新。
export function generateStaticParams() {
  return [];
}

export default async function LocaleLayout({ children, params }: Readonly<{ children: React.ReactNode; params: Promise<{ locale: string }> }>) {
  const { locale } = await params;
  if (!['de', 'en', 'zh'].includes(locale)) notFound();
  return (
    <RootHtml lang={locale}>
      <SiteShellFrame lang={locale as Locale}>{children}</SiteShellFrame>
    </RootHtml>
  );
}
