import './globals.css';
import LocaleNotFound from './[locale]/not-found';
import { RootHtml, rootViewport } from '@/components/root-html';

export const viewport = rootViewport;

// 多根布局下无单一 layout 可拼 404，用 global-not-found 兜底未匹配路由。
export default async function GlobalNotFound() {
  return (
    <RootHtml lang="de">
      <LocaleNotFound />
    </RootHtml>
  );
}
