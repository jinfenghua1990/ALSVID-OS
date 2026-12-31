import type { Metadata } from 'next';
import '../globals.css';
import { RootHtml, rootMetadata, rootViewport } from '@/components/root-html';

// 无语言前缀的根布局（/ 重定向、/design-preview 审核预览），与 [locale] 并列为多根布局。
export const metadata: Metadata = rootMetadata();
export const viewport = rootViewport;

export default function MiscLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <RootHtml lang="de">{children}</RootHtml>;
}
