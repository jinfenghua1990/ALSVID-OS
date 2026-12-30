import type { Metadata } from 'next';
import Link from 'next/link';
import { type Locale } from '@/lib/alsvid-api';
import { pageTitle } from '@/lib/seo';

const I18N = {
  de: {
    title: 'Newsletter & Updates',
    headline: 'Neuigkeiten von ALSVID',
    subline: 'Die direkte E-Mail-Anmeldung wird derzeit vorbereitet. Aktuelle Modellnews, technische Updates und Servicethemen finden Sie direkt in unseren Modellseiten und im Support-Bereich.',
    serviceBtn: 'Kontakt & Support',
    exploreBikes: 'E-Bikes entdecken',
    backHome: 'Zur Startseite',
  },
  en: {
    title: 'Newsletter & Updates',
    headline: 'ALSVID Updates',
    subline: 'Direct email sign-up is currently unavailable. Explore our latest e-bike releases, specifications, and customer support directly on our website.',
    serviceBtn: 'Contact & Support',
    exploreBikes: 'Explore E-Bikes',
    backHome: 'Back to Homepage',
  },
  zh: {
    title: '动态资讯与订阅说明',
    headline: '获取 ALSVID 最新动态',
    subline: '邮件订阅服务正在升级接入中，暂不采集邮箱地址。欢迎直接浏览在售车型或前往服务与支持中心联系我们。',
    serviceBtn: '联系与支持',
    exploreBikes: '浏览在售车型',
    backHome: '返回官网首页',
  },
};

type Props = {
  params: Promise<{ locale: Locale }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = I18N[locale] || I18N.de;
  return {
    title: pageTitle(t.title),
    description: t.subline,
    robots: { index: false, follow: false },
  };
}

export default async function NewsletterPage({ params }: Props) {
  const { locale } = await params;
  const t = I18N[locale] || I18N.de;

  return (
    <main className="container" style={{ minHeight: '65vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'clamp(32px,8vw,64px) 20px' }}>
      <div style={{ maxWidth: 640, width: '100%', textAlign: 'center', background: 'var(--color-surface, #ffffff)', padding: 'clamp(28px,6vw,48px) clamp(20px,5vw,32px)', boxSizing: 'border-box', borderRadius: 24, border: '1px solid #e2e2da', boxShadow: '0 4px 24px rgba(0,0,0,0.04)' }}>
        <p className="eyebrow" style={{ margin: '0 0 10px' }}>ALSVID / NEWSLETTER</p>
        <h1 style={{ fontSize: 26, fontWeight: 700, margin: '0 0 12px', color: 'var(--color-text, #111827)' }}>{t.headline}</h1>
        <p style={{ fontSize: 15, color: 'var(--color-text-muted, #4b5563)', lineHeight: 1.6, margin: '0 0 28px' }}>{t.subline}</p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 24 }}>
          <Link href={`/${locale}/e-bikes`} className="button" style={{ textDecoration: 'none' }}>{t.exploreBikes}</Link>
          <Link href={`/${locale}/services`} className="button secondary" style={{ textDecoration: 'none' }}>{t.serviceBtn}</Link>
        </div>
        <Link href={`/${locale}`} style={{ fontSize: 14, color: 'var(--color-text-muted, #4b5563)', textDecoration: 'none' }}>
          ← {t.backHome}
        </Link>
      </div>
    </main>
  );
}
