'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { Locale } from '@/lib/alsvid-api';

interface BrandViewProps {
  locale: Locale;
}

const I18N = {
  zh: {
    b01ImageAlt: 'ALSVID 品牌视觉',
    b02ImageAlt: 'ALSVID 产品设计视觉',
    b05ImageAlt: 'ALSVID 骑行生活方式视觉',
    b01Eyebrow: 'ALSVID · BRAND MANIFESTO',
    b01Title: 'ALSVID®',
    b01Sub: '为日常旅程设计的电动自行车',
    b02Heading: '品牌理念',
    b02Intro: '为日常旅程而设计',
    b02Body: 'ALSVID 关注日常出行中的自由与便利。我们持续探索简洁、实用的电动自行车设计，让每一段旅程都更从容。',
    b03Heading: '设计哲学',
    b03Tagline: '简洁 · 实用 · 日常',
    b03Desc: '以简洁、实用为设计方向。具体功能、材料与尺寸请以各车型页面公布的信息为准。',
    b04Heading: '技术与创新',
    b04Tagline: '了解 ALSVID 的车型与设计方向',
    b04Items: [
      { title: '车型信息', desc: '查看各车型页面，了解已公布的规格与配置。' },
      { title: '设计细节', desc: '不同车型的结构与功能信息以产品介绍为准。' },
      { title: '出行选择', desc: '根据你的日常路线与需求，探索适合的车型。' }
    ],
    b05Heading: '品牌生活方式',
    b05Tagline: '穿梭于晨光中的石砖小巷，远赴于周末的原野森林',
    b05Desc: '从日常通勤到周末出行，探索适合自己的骑行方式。车型的续航、折叠与携带信息请以商品页面公布的规格为准。',
    b06Heading: '品牌愿景',
    b06Manifesto: '发现 ALSVID 电动自行车',
    b06Sub: '',
    b06Cta: '探索全部车型 →'
  },
  de: {
    b01ImageAlt: 'ALSVID Markenmotiv',
    b02ImageAlt: 'ALSVID Produktdesign',
    b05ImageAlt: 'ALSVID Lifestyle-Motiv',
    b01Eyebrow: 'ALSVID · MARKENMANIFEST',
    b01Title: 'ALSVID®',
    b01Sub: 'Elektrofahrräder für den Alltag',
    b02Heading: 'Die Marke ALSVID',
    b02Intro: 'Für Wege im Alltag',
    b02Body: 'ALSVID beschäftigt sich mit Freiheit und Komfort im Alltag. Wir erkunden klare, praktische Designs für Elektrofahrräder, damit jede Fahrt entspannt beginnen kann.',
    b03Heading: 'Designphilosophie',
    b03Tagline: 'Klarheit · Funktion · Alltag',
    b03Desc: 'Klarheit und Alltagstauglichkeit geben die Richtung vor. Angaben zu Funktionen, Materialien und Maßen finden Sie auf den jeweiligen Produktseiten.',
    b04Heading: 'Technologie & Innovation',
    b04Tagline: 'Modelle und Design entdecken',
    b04Items: [
      { title: 'Modellinformationen', desc: 'Auf den Produktseiten finden Sie die veröffentlichten Spezifikationen und Ausstattungen.' },
      { title: 'Designdetails', desc: 'Angaben zu Aufbau und Funktionen finden Sie in der jeweiligen Produktbeschreibung.' },
      { title: 'Für unterwegs', desc: 'Entdecken Sie Modelle passend zu Ihren täglichen Wegen und Anforderungen.' }
    ],
    b05Heading: 'Brand Lifestyle',
    b05Tagline: 'Vom Kopfsteinpflaster historischer Altstädte bis zu einsamen Waldwegen am Wochenende',
    b05Desc: 'Vom täglichen Arbeitsweg bis zum Ausflug am Wochenende: Entdecken Sie passende Fahrmöglichkeiten. Angaben zu Reichweite, Faltung und Transport finden Sie in den veröffentlichten Produktdaten.',
    b06Heading: 'Markenvision',
    b06Manifesto: 'ALSVID Elektrofahrräder entdecken',
    b06Sub: '',
    b06Cta: 'Modelle entdecken →'
  },
  en: {
    b01ImageAlt: 'ALSVID brand image',
    b02ImageAlt: 'ALSVID product design image',
    b05ImageAlt: 'ALSVID lifestyle image',
    b01Eyebrow: 'ALSVID · BRAND MANIFESTO',
    b01Title: 'ALSVID®',
    b01Sub: 'Electric bikes for everyday journeys',
    b02Heading: 'The ALSVID Brand',
    b02Intro: 'Made for everyday journeys',
    b02Body: 'ALSVID focuses on freedom and convenience in everyday travel. We explore clear, practical electric bike designs to make each journey feel more considered.',
    b03Heading: 'Design Philosophy',
    b03Tagline: 'Clarity · Practicality · Everyday Use',
    b03Desc: 'Clarity and practicality guide the design direction. See each model page for published details about features, materials, and dimensions.',
    b04Heading: 'Technology & Innovation',
    b04Tagline: 'Explore ALSVID models and design',
    b04Items: [
      { title: 'Model details', desc: 'Visit each model page for its published specifications and equipment.' },
      { title: 'Design details', desc: 'See the product information for details about each model’s construction and features.' },
      { title: 'For your journeys', desc: 'Explore models that suit your everyday routes and needs.' }
    ],
    b05Heading: 'Lifestyle in Motion',
    b05Tagline: 'From morning historic city avenues to weekend country escapes',
    b05Desc: 'From daily commutes to weekend trips, explore ways to ride that suit you. See published product details for information about range, folding, and transport.',
    b06Heading: 'Our Vision',
    b06Manifesto: 'Discover ALSVID electric bikes',
    b06Sub: '',
    b06Cta: 'Explore all models →'
  }
};


// B04 技术区单独导出：CMS 版品牌页没有 tech 锚点区块时，品牌页在
// CMS 区块后补这一节，使页脚/旧站的 /brand#tech 落点真实存在。
// 文案与兜底版 BrandView 共用同一份，不另编内容。
export function BrandTechSection({ locale }: BrandViewProps) {
  const t = I18N[locale] || I18N.zh;
  return (
      <section id="tech" className="brand-tech" data-module-id="ALSVID-B04" style={{ padding: 'clamp(56px, 8vw, 96px) 24px', background: '#141a17', color: '#ffffff', scrollMarginTop: '110px' }}>
        <div style={{ maxWidth: 1120, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#9edb44', letterSpacing: '0.12em', textTransform: 'uppercase' }}>{t.b04Heading}</span>
            <h2 style={{ fontSize: 'clamp(28px, 4vw, 40px)', fontWeight: 700, margin: '12px 0 0' }}>{t.b04Tagline}</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 32 }}>
            {t.b04Items.map((item, idx) => (
              <div key={idx} className="brand-tech__item" style={{ borderTop: '1px solid rgba(255, 255, 255, 0.24)', padding: '32px 0' }}>
                <span style={{ display: 'inline-block', color: '#9edb44', fontSize: 24, fontWeight: 700, marginBottom: 12 }}>0{idx + 1}</span>
                <h3 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 10px', color: '#ffffff' }}>{item.title}</h3>
                <p style={{ fontSize: 14, lineHeight: 1.7, color: 'rgba(255, 255, 255, 0.75)', margin: 0 }}>{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
  );
}

export function BrandView({ locale }: BrandViewProps) {
  const t = I18N[locale] || I18N.zh;

  return (
    <div className="brand-story-page brand-page" style={{ color: '#141a17', background: '#ffffff' }}>
      {/* ─── B01 · 品牌形象主视觉 ─── */}
      <section
        className="brand-hero" data-module-id="ALSVID-B01"
        style={{
          position: 'relative',
          minHeight: '88vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          background: '#0d1210',
          color: '#ffffff',
          padding: '80px 24px',
          overflow: 'hidden'
        }}
      >
        <div style={{ position: 'absolute', inset: 0, zIndex: 1, opacity: 0.45 }}>
          <Image
            src="/api/public/home-media/01a1dd2a-19f7-7e51-86c8-6cef96e056d2"
            alt={t.b01ImageAlt}
            fill
            priority
            style={{ objectFit: 'cover', objectPosition: 'center' }}
            sizes="100vw"
          />
        </div>
        <div style={{ position: 'relative', zIndex: 2, maxWidth: 840 }}>
          <p style={{ letterSpacing: '0.24em', fontSize: 13, fontWeight: 600, color: '#9edb44', marginBottom: 16, textTransform: 'uppercase' }}>
            {t.b01Eyebrow}
          </p>
          <h1 style={{ fontSize: 'clamp(44px, 7vw, 84px)', fontWeight: 800, letterSpacing: '-0.02em', margin: '0 0 20px', lineHeight: 1.05 }}>
            {t.b01Title}
          </h1>
          <p style={{ fontSize: 'clamp(17px, 2.2vw, 22px)', color: 'rgba(255, 255, 255, 0.85)', lineHeight: 1.5, margin: 0 }}>
            {t.b01Sub}
          </p>
        </div>
      </section>

      {/* ─── B02 · 品牌故事 ─── */}
      <section className="brand-split" data-module-id="ALSVID-B02" style={{ padding: 'clamp(56px, 8vw, 96px) 24px', background: '#fafbfa', borderBottom: '1px solid #edf2ee' }}>
        <div style={{ maxWidth: 1120, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '48px 64px', alignItems: 'center' }}>
          <div>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#2e694e', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{t.b02Heading}</span>
            <h2 style={{ fontSize: 'clamp(28px, 4vw, 42px)', fontWeight: 700, color: '#141a17', margin: '12px 0 20px', lineHeight: 1.2 }}>{t.b02Intro}</h2>
            <p style={{ fontSize: 15, lineHeight: 1.8, color: '#4b5563', margin: 0 }}>{t.b02Body}</p>
          </div>
          <div style={{ position: 'relative', height: 380, overflow: 'hidden', borderRadius: 24 }}>
            <Image
              src="/api/public/home-media/01a1dd2a-3189-788f-bf7f-6be73fc5042d"
              alt={t.b02ImageAlt}
              fill
              style={{ objectFit: 'cover' }}
              sizes="(max-width: 768px) 100vw, 50vw"
            />
          </div>
        </div>
      </section>

      {/* ─── B03 · 设计哲学 ─── */}
      <section id="design" className="brand-philosophy" data-module-id="ALSVID-B03" style={{ padding: 'clamp(56px, 8vw, 88px) 24px', textAlign: 'center', background: '#ffffff', borderBottom: '1px solid #edf2ee', scrollMarginTop: '110px' }}>
        <div style={{ maxWidth: 800, margin: '0 auto' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#2e694e', letterSpacing: '0.12em', textTransform: 'uppercase' }}>{t.b03Heading}</span>
          <h2 style={{ fontSize: 'clamp(32px, 4.5vw, 48px)', fontWeight: 800, color: '#141a17', margin: '14px 0 20px', letterSpacing: '-0.01em' }}>{t.b03Tagline}</h2>
          <p style={{ fontSize: 16, lineHeight: 1.8, color: '#526058', margin: 0 }}>{t.b03Desc}</p>
        </div>
      </section>

      <BrandTechSection locale={locale} />

      {/* ─── B05 · 品牌生活方式 ─── */}
      <section className="brand-lifestyle" data-module-id="ALSVID-B05" style={{ padding: 'clamp(56px, 8vw, 96px) 24px', background: '#fafbfa', borderBottom: '1px solid #edf2ee' }}>
        <div style={{ maxWidth: 1120, margin: '0 auto', textAlign: 'center' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#2e694e', letterSpacing: '0.12em', textTransform: 'uppercase' }}>{t.b05Heading}</span>
          <h2 style={{ fontSize: 'clamp(26px, 3.8vw, 38px)', fontWeight: 700, color: '#141a17', margin: '14px 0 20px' }}>{t.b05Tagline}</h2>
          <p style={{ fontSize: 16, lineHeight: 1.8, color: '#526058', maxWidth: 780, margin: '0 auto 48px' }}>{t.b05Desc}</p>
          <div style={{ position: 'relative', height: 460, overflow: 'hidden', borderRadius: 24 }}>
            <Image
              src="/api/public/home-media/01a1dd2a-0370-7021-a8c3-24dd9028a8a4"
              alt={t.b05ImageAlt}
              fill
              style={{ objectFit: 'cover' }}
              sizes="100vw"
            />
          </div>
        </div>
      </section>

      {/* ─── B06 · 品牌愿景 ─── */}
      <section
        className="brand-vision" data-module-id="ALSVID-B06"
        style={{
          padding: '110px 24px',
          textAlign: 'center',
          background: 'radial-gradient(ellipse at center, #1b2620 0%, #0d1210 100%)',
          color: '#ffffff'
        }}
      >
        <div style={{ maxWidth: 840, margin: '0 auto' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#9edb44', letterSpacing: '0.16em', textTransform: 'uppercase' }}>{t.b06Heading}</span>
          <h2 style={{ fontSize: 'clamp(36px, 6vw, 64px)', fontWeight: 800, margin: '18px 0 16px', letterSpacing: '-0.01em', lineHeight: 1.15 }}>
            {t.b06Manifesto}
          </h2>
          {t.b06Sub && <p style={{ fontSize: 16, color: 'rgba(255, 255, 255, 0.72)', letterSpacing: '0.04em', margin: '0 0 36px' }}>{t.b06Sub}</p>}
          <div>
            <Link
              href={`/${locale}/e-bikes`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: '#ffffff',
                color: '#141a17',
                padding: '16px 36px',
                borderRadius: 30,
                fontSize: 16,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              {t.b06Cta}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
