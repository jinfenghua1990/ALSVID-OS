import Link from 'next/link';
import { locale as rootLocale } from 'next/root-params';

type Locale = 'de' | 'en' | 'zh';
const LOCALES = new Set<Locale>(['de', 'en', 'zh']);

const COPY: Record<Locale, { heading: string; lead: string; home: string; bikes: string }> = {
  de: {
    heading: 'Seite nicht gefunden',
    lead: 'Diese Seite ist nicht mehr verfügbar oder wurde noch nicht veröffentlicht.',
    home: 'Zur Startseite',
    bikes: 'E-Bikes entdecken',
  },
  en: {
    heading: 'Page not found',
    lead: 'This page is unavailable or has not been published yet.',
    home: 'ALSVID home',
    bikes: 'Explore E-Bikes',
  },
  zh: {
    heading: '页面未找到',
    lead: '该页面不存在、已移动或尚未正式发布。',
    home: '返回首页',
    bikes: '浏览在售车型',
  },
};

export default async function LocaleNotFound() {
  // 用 root-params 取语言段：headers() 会让整个 [locale] 段被迫动态渲染、全站无法静态化。
  // global-not-found 无语言段时回退德语（与旧 middleware 对未知前缀的回退一致）。
  const param = await rootLocale().catch(() => null);
  const locale: Locale = param && LOCALES.has(param as Locale) ? (param as Locale) : 'de';
  const copy = COPY[locale];
  return (
    <main className="container content-page" style={{ minHeight: '60vh', padding: '72px 20px' }}>
      <p className="eyebrow">404</p>
      <h1>{copy.heading}</h1>
      <p className="lede">{copy.lead}</p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
        <Link className="button" href={`/${locale}`}>{copy.home}</Link>
        <Link className="button secondary" href={`/${locale}/e-bikes`}>{copy.bikes}</Link>
      </div>
    </main>
  );
}
