import React, { useEffect, useMemo, useState } from 'react';
import {setPageMetadata} from '../seo.js';
import './catalog.css';

const words = {
  zh: { eyebrow: 'ALSVID / ELECTRIC MOBILITY', title: '让每一次出发，都更从容。', intro: '探索已由 ALSVID 发布的产品、服务与车辆支持。', browse: '探索产品', owner: '车主中心', dealer: '经销商中心', empty: '产品目录正在准备中。', error: '暂时无法加载产品目录。' },
  en: { eyebrow: 'ALSVID / ELECTRIC MOBILITY', title: 'Move with confidence.', intro: 'Explore products, service and vehicle support published by ALSVID.', browse: 'Explore products', owner: 'Owner centre', dealer: 'Dealer centre', empty: 'Our product catalogue is being prepared.', error: 'The product catalogue is temporarily unavailable.' },
  de: { eyebrow: 'ALSVID / ELECTRIC MOBILITY', title: 'Mit Vertrauen unterwegs.', intro: 'Entdecken Sie von ALSVID veröffentlichte Produkte und Services.', browse: 'Produkte entdecken', owner: 'Kundenbereich', dealer: 'Händlerbereich', empty: 'Unser Produktkatalog wird vorbereitet.', error: 'Der Produktkatalog ist vorübergehend nicht verfügbar.' },
};
const referenceLabels = {
  zh: { title: '产品介绍', cup: '杯架', locations: '网点', sales: '销售网点', service: '服务网点' },
  en: { title: 'Product stories', cup: 'Cup holder', locations: 'Locations', sales: 'Sales locations', service: 'Service locations' },
  de: { title: 'Produktvorstellungen', cup: 'Becherhalter', locations: 'Standorte', sales: 'Verkaufsstandorte', service: 'Servicestandorte' },
};
export default function HomePage({ lang = 'en' }) {
  const [data, setData] = useState(null), [landing, setLanding] = useState(null), [error, setError] = useState(false);
  // 装修版首页：一套中文版式，发布时按语言各生成一份快照；该语言没发布就回退默认模板。
  const [layout, setLayout] = useState(null);
  useEffect(() => {
    let active = true;
    setLayout(null);
    fetch(`/api/site/layout?locale=${encodeURIComponent(lang)}`, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).then(next => { if (active) setLayout(next); }).catch(() => {});
    return () => { active = false; };
  }, [lang]);
  const t={...words[lang],...(landing||{})};
  useEffect(() => { let active=true;Promise.all([fetch(`/api/catalog/products?lang=${lang}&page=1`).then(r=>{if(!r.ok)throw Error();return r.json()}),fetch(`/api/catalog/homepage?lang=${lang}`).then(r=>r.ok?r.json():null).catch(()=>null)]).then(([catalog,home])=>{if(active){setData(catalog);setLanding(home)}}).catch(()=>{if(active)setError(true)});return()=>{active=false}; }, [lang]);
  useEffect(() => setPageMetadata({
    lang,
    title: t.title,
    description: t.intro,
    path: lang === 'zh' ? '/www/zh' : lang === 'de' ? '/www/de' : '/',
    alternates: [
      { lang: 'en', path: '/' },
      { lang: 'zh', path: '/www/zh' },
      { lang: 'de', path: '/www/de' },
      { lang: 'x-default', path: '/' },
    ],
  }), [lang, t.title, t.intro]);
  const products = useMemo(() => landing ? landing.products || [] : (data?.items || []).slice(0,3), [data, landing]);
  // 装修版对三语通用：中文版式 + 该语言的文本层快照；缺该语言快照时走下面的默认模板。
  if (layout?.html) return <div className="alsvid-layout-stage" lang={lang}>
    <style dangerouslySetInnerHTML={{ __html: layout.css || '' }} />
    <div dangerouslySetInnerHTML={{ __html: layout.html }} />
  </div>;
  return <div className="catalog-site"><header className="catalog-header"><a className="catalog-brand" href="/"><img className="alsvid-brand-logo" src="/alsvid-logo.png" alt="ALSVID" /><span>Electric mobility</span></a><nav><a href="/www/zh" aria-current={lang==='zh'?'page':undefined}>中文</a><a href="/www/en" aria-current={lang==='en'?'page':undefined}>EN</a><a href="/www/de" aria-current={lang==='de'?'page':undefined}>DE</a></nav></header><main>
    <section className="catalog-intro" style={{ paddingBottom: 72 }}><p className="catalog-eyebrow">{t.eyebrow}</p><h1>{t.title}</h1><p style={{ maxWidth: 560, fontSize: 18, lineHeight: 1.8 }}>{t.intro}</p><p style={{ marginTop: 32, display: 'flex', gap: 16, flexWrap: 'wrap' }}><a className="catalog-home-button" href={`/catalog/${lang}`}>{t.browse} →</a><a className="catalog-home-link" href="/my">{t.owner}</a><a className="catalog-home-link" href="/dealer">{t.dealer}</a></p></section>
    <section><div className="catalog-eyebrow">{t.browse}</div>{error ? <p className="catalog-state">{t.error}</p> : !data ? <p className="catalog-state">…</p> : products.length ? <div className="catalog-grid">{products.slice(0, 3).map(product => <a className="catalog-card" key={product.id} href={`/catalog/${lang}/${encodeURIComponent(product.id)}`}><div className="catalog-card-image">{product.images[0] ? <img src={product.images[0].url} alt={product.title} loading="lazy" /> : <div className="catalog-no-image">{product.title}</div>}</div><div className="catalog-card-copy"><p className="catalog-eyebrow">{product.kind}</p><h2>{product.title}</h2></div></a>)}</div> : <p className="catalog-state">{t.empty}</p>}</section>
    <section><h2>{referenceLabels[lang].title}</h2><nav aria-label={referenceLabels[lang].title} style={{display:'flex',gap:16,flexWrap:'wrap'}}>{[['l7','A1'],['l1','L1'],['fc1','A1 Ultra'],['fc2','L1 Pro'],['accessory-cup-holder',referenceLabels[lang].cup]].map(([slug,label])=><a key={slug} href={`/${lang}/explore/${slug}`}>{label}</a>)}</nav></section>
    <section><h2>{referenceLabels[lang].locations}</h2><nav aria-label={referenceLabels[lang].locations} style={{display:'flex',gap:16,flexWrap:'wrap'}}><a href={`/${lang}/dealers/locations`}>{referenceLabels[lang].sales}</a><a href={`/${lang}/service-locations`}>{referenceLabels[lang].service}</a></nav></section>
  </main><footer className="catalog-footer"><img className="alsvid-brand-logo" src="/alsvid-logo.png" alt="ALSVID" /><span>Electric mobility</span></footer></div>;
}
