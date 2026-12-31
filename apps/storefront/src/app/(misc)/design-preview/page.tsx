import type { Metadata } from 'next';
import Home from '../../[locale]/page';
import ProductPage from '../../[locale]/e-bikes/[slug]/page';
import CartRoute from '../../[locale]/cart/page';
import { SiteShellFrame } from '@/components/site-shell-frame';
import { ShellReviewConfirm } from '@/components/shell-review-confirm';
import { apiOrigin } from '@/lib/origins';
import { getProducts, type Locale, type SiteAnnouncementConfig, type SiteHeaderConfig, type SiteFooterConfig } from '@/lib/alsvid-api';
import { renderForShellReview } from '@/lib/shell-review-context';
import '../../globals.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '装修审核预览', robots: { index: false, follow: false, nocache: true }, referrer: 'no-referrer' };
type Review = {
  locale: Locale; device: string; context: 'home' | 'product' | 'cart';
  kind: 'announcement' | 'header' | 'footer';
  config: SiteAnnouncementConfig | SiteHeaderConfig | SiteFooterConfig | null;
  draft: boolean; session: string; receipt: string;
};
export default async function DesignPreview({ searchParams }: { searchParams: Promise<{ token?: string; parent?: string }> }) {
  const query = await searchParams;
  let result: Review;
  let parentOrigin: string;
  try {
    if (typeof query.token !== 'string' || query.token.length > 4096 || typeof query.parent !== 'string') throw Error('invalid');
    const parent = new URL(query.parent);
    if (!['http:', 'https:'].includes(parent.protocol) || parent.origin !== query.parent) throw Error('invalid');
    parentOrigin = parent.origin;
    const origin = apiOrigin();
    if (!origin) throw Error('unconfigured');
    const response = await fetch(origin + '/api/cms/shell-review-preview?token=' + encodeURIComponent(query.token), { cache: 'no-store' });
    if (!response.ok) throw Error('invalid');
    result = await response.json() as Review;
    if (!['zh', 'en', 'de'].includes(result.locale) ||
        !['desktop', 'mobile'].includes(result.device) ||
        !['home', 'product', 'cart'].includes(result.context) ||
        !['announcement', 'header', 'footer'].includes(result.kind) ||
        typeof result.receipt !== 'string') throw Error('invalid');
  } catch {
    return <main style={{ padding: 32 }} role="alert">草稿预览不可用或已失效，请回后台重新生成。</main>;
  }

  const locale = result.locale;
  const params = Promise.resolve({ locale });
  let content;
  try {
    content = await renderForShellReview(async () => {
      if (result.context === 'home') return Home({ params });
      if (result.context === 'cart') return CartRoute({ params, searchParams: Promise.resolve({}) });
      const products = await getProducts(locale, undefined, 'vehicle');
      const product = products.find(p => p.kind === 'vehicle' && p.slug);
      if (!product) throw Error('no preview product');
      return ProductPage({ params: Promise.resolve({ locale, slug: product.slug }) });
    });
    if (!content) throw Error('preview not rendered');
  } catch {
    return <main style={{ padding: 32 }} role="alert">当前页面无法真实预览，未生成确认。请核对前台连接和本语言已发布的车型后重试。</main>;
  }
  return <div lang={locale} style={{ paddingBottom: 80 }}>
    {/* Rendering real page content is visual-only: no checkout, orders or navigation in the review iframe. */}
    <div inert data-shell-review-context={result.context}>
      <SiteShellFrame lang={locale} override={{ kind: result.kind, config: result.config }}>{content}</SiteShellFrame>
    </div>
    <ShellReviewConfirm receipt={result.receipt} session={result.session} locale={locale} device={result.device} context={result.context} draft={result.draft} parentOrigin={parentOrigin} />
  </div>;
}
