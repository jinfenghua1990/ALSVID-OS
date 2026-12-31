'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { Locale, ProductDownload } from '@/lib/alsvid-api';
import { SERVICE_MODELS } from './services-models';
import { LineIcon, type LineIconName } from '@/components/line-icon';

// 卡片图标底座：与首页装修一致的浅底圆角方块 + 线条图标。
function IconBadge({ name, dark = false }: { name: LineIconName; dark?: boolean }) {
  return (
    <span style={{ width: 48, height: 48, borderRadius: 14, background: dark ? 'rgba(255,255,255,0.1)' : '#f0f0ec', color: dark ? '#b8e986' : '#163826', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
      <LineIcon name={name} size={24} />
    </span>
  );
}

interface ServicesViewProps {
  locale: Locale;
  downloads: Record<string, ProductDownload[]>;
  withdrawalPublished: boolean;
  contactEmail: string;
}

const I18N = {
  zh: {
    s01Eyebrow: 'SERVICE & SUPPORT',
    s01Title: '服务与支持',
    s01Sub: '查看已发布的产品资料、服务说明与联系方式。',

    s02Heading: '产品支持',
    s02Sub: '选择车型并查看公开信息；官方说明书、教学视频和认证文件发布后将在此更新',
    manual: '产品说明书 (PDF)',
    video: '快速上手与折叠指引视频',
    techDoc: '已发布产品资料 (PDF)',
    download: '资料待发布',
    watch: '视频待发布',

    s03Heading: '服务政策',
    s03Sub: '请查看可核验的公开资料；具体服务条件以正式文件和订单为准',
    p1Title: '官方质保政策',
    p1Desc: '当前没有可核验的公开保修条款。请以随车文件、订单及 ALSVID 正式公布的保修文件为准。',
    p2Title: '配送与交付',
    p2Desc: '配送范围、费用和预计时效以结账页面及订单确认为准；提交订购申请不代表配送或库存已确认。',
    p3Title: '退换货与零配件保障',
    p3Desc: '退货和撤销权条件请查看适用的销售条款及订单文件。配件供应情况需按具体商品确认。',

    s04Heading: '常见问题 FAQ',
    tabs: ['全部', '产品使用', '电池与充电', '配送与售后'],
    faqs: [
      { cat: 1, q: 'ALSVID 电助力自行车单次充满电可以骑行多远？', a: '续航因车型、配置、载荷、路况和助力设置而异。请以对应车型正式发布的参数和随车文件为准；当前页面没有可核验的续航承诺。' },
      { cat: 1, q: '整车折叠需要工具吗？需要多长时间？', a: '不同车型的操作方式请以随车说明书为准。请先查看本页已发布的车型资料；如未找到对应说明，请联系客户服务确认。' },
      { cat: 2, q: '电池可以拆卸下来在室内单独充电吗？', a: '电池是否可拆卸取决于具体车型和配置。请查阅随车文件或联系客户服务确认，不要在未确认前拆卸。' },
      { cat: 2, q: '冬天低温会对电池寿命和续航有影响吗？', a: '温度和使用条件可能影响电池表现。请遵循对应车型随车文件中的储存、充电和使用说明；相关资料尚未在本页面发布。' },
      { cat: 3, q: '如果车辆在欧洲其他国家出现故障，该如何维修？', a: '请先联系客户服务核实当地可用的授权维修渠道和适用保障。当前官网没有可查询的公开服务网点。' },
      { cat: 3, q: '退换货流程是怎样的？', a: '请查看适用的销售条款和订单文件，或联系客户服务确认适用条件与办理方式。' }
    ],

    s05Heading: '联系与服务',
    s05Sub: '查看当前可用的联系与服务入口。',
    c1Title: '联系客户服务',
    c1Desc: '通过电子邮件联系客户服务，咨询选购、技术与订单问题。',
    c1Btn: '发送邮件咨询 →',
    c1Unavailable: '客户服务邮箱暂未公布。',
    c2Title: '查找服务网点',
    c2Desc: '目前没有可公开查询的服务网点。官网目录有公开门店后将在此显示。',
    c2Btn: '查看网点状态 →',
    c3Title: '申请售后服务',
    c3Desc: '登录车主中心，查看当前账号可用的售后服务功能。',
    c3Btn: '前往车主中心 →'
  },
  de: {
    s01Eyebrow: 'SERVICE & SUPPORT',
    s01Title: 'Service & Support',
    s01Sub: 'Hier finden Sie veröffentlichte Produktinformationen, Servicehinweise und Kontaktmöglichkeiten.',

    s02Heading: 'Produktsupport',
    s02Sub: 'Wählen Sie ein Modell. Offizielle Handbücher, Videos und Zertifikate werden hier nach ihrer Veröffentlichung ergänzt.',
    manual: 'Bedienungsanleitung (PDF)',
    video: 'Videoanleitung zum schnellen Falten',
    techDoc: 'Veröffentlichte Produktdokumente (PDF)',
    download: 'Noch nicht verfügbar',
    watch: 'Noch nicht verfügbar',

    s03Heading: 'Service-Richtlinien',
    s03Sub: 'Bitte prüfen Sie veröffentlichte Unterlagen; maßgeblich sind die offiziellen Dokumente und Ihre Bestellung.',
    p1Title: 'Offizielle Herstellergarantie',
    p1Desc: 'Derzeit sind hier keine überprüfbaren Garantiebedingungen veröffentlicht. Maßgeblich sind die Fahrzeugunterlagen, Ihre Bestellung und die offiziellen ALSVID-Garantiedokumente.',
    p2Title: 'Versand & Lieferung',
    p2Desc: 'Liefergebiet, Kosten und voraussichtliche Lieferzeit richten sich nach der Anzeige im Checkout und Ihrer Bestellbestätigung. Eine Bestellanfrage bestätigt weder Lagerbestand noch Versand.',
    p3Title: 'Rückgabe & Ersatzteilgarantie',
    p3Desc: 'Bedingungen für Rückgabe und Widerruf finden Sie in den anwendbaren Verkaufsbedingungen und Bestellunterlagen. Die Verfügbarkeit von Ersatzteilen muss je Artikel geprüft werden.',

    s04Heading: 'Häufig gestellte Fragen (FAQ)',
    tabs: ['Alle', 'Produktnutzung', 'Akku & Laden', 'Lieferung & Service'],
    faqs: [
      { cat: 1, q: 'Wie weit kann ich mit einer Akkuladung fahren?', a: 'Die Reichweite hängt von Modell, Ausstattung, Zuladung, Strecke und Unterstützungsstufe ab. Maßgeblich sind die veröffentlichten Modellangaben und Fahrzeugunterlagen; hier liegt derzeit keine überprüfbare Reichweitenzusage vor.' },
      { cat: 1, q: 'Benötige ich Werkzeug zum Zusammenklappen?', a: 'Die Bedienung hängt vom jeweiligen Modell ab. Bitte prüfen Sie die veröffentlichten Modellunterlagen auf dieser Seite. Falls die benötigten Hinweise fehlen, wenden Sie sich an den Kundenservice.' },
      { cat: 2, q: 'Kann der Akku zum Laden entnommen werden?', a: 'Das hängt vom Modell und der Ausstattung ab. Bitte prüfen Sie die Fahrzeugunterlagen oder wenden Sie sich vor dem Ausbau an den Kundenservice.' },
      { cat: 2, q: 'Funktioniert der Akku auch im Winter zuverlässig?', a: 'Temperatur und Nutzung können die Akkuleistung beeinflussen. Bitte beachten Sie die Hinweise in den Fahrzeugunterlagen; diese sind auf dieser Seite noch nicht verfügbar.' },
      { cat: 3, q: 'Was mache ich bei einem Defekt im europäischen Ausland?', a: 'Bitte kontaktieren Sie unseren Kundenservice, um verfügbare autorisierte Werkstätten und die geltenden Leistungen zu prüfen. Eine öffentliche Servicestellenliste ist derzeit nicht verfügbar.' },
      { cat: 3, q: 'Wie läuft eine Rücksendung ab?', a: 'Bitte prüfen Sie die für Ihre Bestellung geltenden Verkaufsbedingungen oder wenden Sie sich an den Kundenservice, um Voraussetzungen und Ablauf zu klären.' }
    ],

    s05Heading: 'Kontakt & Hilfe',
    s05Sub: 'Aktuelle Kontakt- und Serviceangebote im Überblick.',
    c1Title: 'Kundenservice kontaktieren',
    c1Desc: 'Kontaktieren Sie den Kundenservice per E-Mail bei Fragen zu Auswahl, Technik oder Bestellung.',
    c1Btn: 'E-Mail schreiben →',
    c1Unavailable: 'Die E-Mail-Adresse des Kundenservice ist derzeit nicht veröffentlicht.',
    c2Title: 'Servicestellen finden',
    c2Desc: 'Derzeit sind keine öffentlich abfragbaren Servicestellen verfügbar. Öffentliche Standorte werden hier angezeigt, sobald sie vorliegen.',
    c2Btn: 'Servicestellen-Status →',
    c3Title: 'Reparaturanfrage stellen',
    c3Desc: 'Melden Sie sich im Kundenbereich an, um die für Ihr Konto verfügbaren Servicefunktionen zu sehen.',
    c3Btn: 'Zum Kundenbereich →'
  },
  en: {
    s01Eyebrow: 'SERVICE & SUPPORT',
    s01Title: 'Service & Support',
    s01Sub: 'Find published product information, service guidance, and contact options.',

    s02Heading: 'Product Support',
    s02Sub: 'Select a model. Official manuals, videos, and certificates will be added here when published.',
    manual: 'User Manual (PDF)',
    video: 'Quick Start & Folding Tutorial',
    techDoc: 'Published Product Documents (PDF)',
    download: 'Not yet available',
    watch: 'Not yet available',

    s03Heading: 'Service Policies',
    s03Sub: 'Refer to verifiable published information; official documents and your order determine the applicable terms.',
    p1Title: 'Warranty Policy',
    p1Desc: 'Verifiable warranty terms are not currently published here. Refer to the bike documents, your order, and official ALSVID warranty documents.',
    p2Title: 'Shipping & Delivery',
    p2Desc: 'Delivery areas, charges, and estimated timing are shown at checkout and confirmed with your order. A non-binding order request does not confirm stock or dispatch.',
    p3Title: 'Returns & Spare Parts',
    p3Desc: 'Check the sales terms and order documents that apply to your purchase for return and withdrawal conditions. Spare-part availability must be confirmed for each item.',

    s04Heading: 'Frequently Asked Questions (FAQ)',
    tabs: ['All', 'Product Usage', 'Battery & Charging', 'Shipping & Service'],
    faqs: [
      { cat: 1, q: 'What is the riding range on a single charge?', a: 'Range varies with model, configuration, load, route, and assist settings. Refer to the published model information and bike documents; this page does not currently have a verified range claim.' },
      { cat: 1, q: 'Are tools required to fold the bike?', a: 'Folding instructions depend on the model. Check the published model documents on this page; contact customer support if the relevant instructions are not available.' },
      { cat: 2, q: 'Can the battery be removed for indoor charging?', a: 'This depends on the model and configuration. Check the bike documents or contact customer support before attempting to remove it.' },
      { cat: 2, q: 'Does cold winter weather affect battery life?', a: 'Temperature and use can affect battery performance. Follow the instructions in the bike documents; they are not yet available on this page.' },
      { cat: 3, q: 'How do I get service if travelling abroad in Europe?', a: 'Contact customer support to confirm available authorized workshops and applicable coverage. A public service-location directory is not currently available.' },
      { cat: 3, q: 'How do returns work?', a: 'Check the sales terms and order documents that apply to your purchase, or contact customer support to confirm the requirements and process.' }
    ],

    s05Heading: 'Contact & Service Channels',
    s05Sub: 'View currently available contact and service options.',
    c1Title: 'Contact Customer Support',
    c1Desc: 'Contact customer support by email with questions about products, technical topics, or orders.',
    c1Btn: 'Send Message →',
    c1Unavailable: 'The customer support email address is not currently published.',
    c2Title: 'Find Service Locations',
    c2Desc: 'There are currently no publicly searchable service locations. Published locations will appear here when available.',
    c2Btn: 'Check location status →',
    c3Title: 'Request after-sales service',
    c3Desc: 'Sign in to the owner centre to see which after-sales functions are currently available to your account.',
    c3Btn: 'Open owner centre →'
  }
};

export function ServicesView({ locale, downloads = {}, withdrawalPublished, contactEmail }: ServicesViewProps) {
  const t = I18N[locale] || I18N.zh;
  const [selectedModel, setSelectedModel] = useState('a1-ultra');
  const [activeTab, setActiveTab] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const filteredFaqs = activeTab === 0 ? t.faqs : t.faqs.filter(f => f.cat === activeTab);
  const activeModelObj = SERVICE_MODELS.find(m => m.key === selectedModel) || SERVICE_MODELS[0];
  const modelDownloads = downloads[activeModelObj.slug] || [];
  const manuals = modelDownloads.filter(document => /manual|handbuch|说明书/i.test(document.title));

  return (
    <div className="services-page story-page" style={{ color: '#141a17', background: '#ffffff' }}>
      {/* ─── S01 · 服务与支持形象主视觉 ─── */}
      <section
        className="services-hero" data-module-id="ALSVID-S01"
        style={{
          position: 'relative',
          padding: 'clamp(56px, 8vw, 88px) 24px',
          textAlign: 'center',
          background: 'linear-gradient(180deg, #f4f7f5 0%, #ffffff 100%)',
          borderBottom: '1px solid #e5ebe7'
        }}
      >
        <div style={{ maxWidth: 760, margin: '0 auto' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#2e694e', letterSpacing: '0.14em', textTransform: 'uppercase' }}>
            {t.s01Eyebrow}
          </span>
          <h1 style={{ fontSize: 'clamp(34px, 5vw, 54px)', fontWeight: 800, margin: '14px 0 16px', letterSpacing: '-0.02em', color: '#141a17' }}>
            {t.s01Title}
          </h1>
          <p style={{ fontSize: 17, color: '#526058', lineHeight: 1.6, margin: 0 }}>
            {t.s01Sub}
          </p>
          <nav className="story-anchor-nav" aria-label={t.s01Title}>
            <a href="#product-support">{t.s02Heading}</a>
            <a href="#service-policies">{t.s03Heading}</a>
            <a href="#faq">{t.s04Heading}</a>
            <a href="#contact">{t.s05Heading}</a>
          </nav>
        </div>
      </section>

      {/* ─── S02 · 产品支持（四款车型联动说明书/视频/技术资料） ─── */}
      <section id="product-support" className="services-section" data-module-id="ALSVID-S02" style={{ padding: 'clamp(56px, 8vw, 88px) 24px', maxWidth: 1120, margin: '0 auto', scrollMarginTop: 80 }}>
        <div style={{ textAlign: 'center', marginBottom: 44 }}>
          <h2 style={{ fontSize: 'clamp(26px, 3.6vw, 36px)', fontWeight: 700, margin: '0 0 10px' }}>{t.s02Heading}</h2>
          <p style={{ fontSize: 15, color: '#667d70', margin: 0 }}>{t.s02Sub}</p>
        </div>

        {/* 车型切换 Tab */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 40 }}>
          {SERVICE_MODELS.map(m => (
            <button
              key={m.key}
              type="button"
              className="svc-model-tab" aria-pressed={selectedModel === m.key}
              onClick={() => setSelectedModel(m.key)}
              style={{
                padding: '12px 28px',
                borderRadius: 24,
                border: selectedModel === m.key ? '2px solid #163826' : '1px solid #dce4de',
                background: selectedModel === m.key ? '#163826' : '#ffffff',
                color: selectedModel === m.key ? '#ffffff' : '#22382c',
                fontSize: 15,
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {m.name}
            </button>
          ))}
        </div>

        {/* 车型支持资料三卡片 */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 24 }}>
          <div className="svc-tile" style={{ padding: 28, background: '#f8faf9', border: '1px solid #e2e8e4', borderRadius: 20 }}>
            <IconBadge name="manual" />
            <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 8px' }}>{activeModelObj.name} · {t.manual}</h3>
            {manuals.length ? <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 10 }}>{manuals.map(document => <li key={document.id}><a href={document.downloadUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#163826', fontWeight: 600, fontSize: 14 }}>{document.title} · PDF ↗</a></li>)}</ul> : <><p style={{ fontSize: 13, color: '#627269', lineHeight: 1.6, margin: '0 0 20px' }}>{locale === 'zh' ? '官方说明书尚未在本页面发布。' : locale === 'de' ? 'Das offizielle Handbuch ist auf dieser Seite noch nicht veröffentlicht.' : 'The official manual is not yet published on this page.'}</p><span aria-disabled="true" style={{ color: '#68756d', fontWeight: 600, fontSize: 14 }}>{t.download}</span></>}
          </div>

          <div className="svc-tile" style={{ padding: 28, background: '#f8faf9', border: '1px solid #e2e8e4', borderRadius: 20 }}>
            <IconBadge name="video" />
            <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 8px' }}>{activeModelObj.name} · {t.video}</h3>
            <p style={{ fontSize: 13, color: '#627269', lineHeight: 1.6, margin: '0 0 20px' }}>{locale === 'zh' ? '官方教学视频尚未在本页面发布。' : locale === 'de' ? 'Ein offizielles Anleitungsvideo ist auf dieser Seite noch nicht veröffentlicht.' : 'An official tutorial video is not yet published on this page.'}</p>
            <span aria-disabled="true" style={{ color: '#68756d', fontWeight: 600, fontSize: 14 }}>{t.watch}</span>
          </div>

          <div className="svc-tile" style={{ padding: 28, background: '#f8faf9', border: '1px solid #e2e8e4', borderRadius: 20 }}>
            <IconBadge name="doc" />
            <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 8px' }}>{activeModelObj.name} · {t.techDoc}</h3>
            {modelDownloads.length ? <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 10 }}>{modelDownloads.map(document => <li key={document.id}><a href={document.downloadUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#163826', fontWeight: 600, fontSize: 14 }}>{document.title} · PDF ↗</a></li>)}</ul> : <><p style={{ fontSize: 13, color: '#627269', lineHeight: 1.6, margin: '0 0 20px' }}>{locale === 'zh' ? '该车型尚无可公开下载的产品 PDF 资料。' : locale === 'de' ? 'Für dieses Modell sind noch keine öffentlichen Produkt-PDFs verfügbar.' : 'No public product PDFs are currently available for this model.'}</p><span aria-disabled="true" style={{ color: '#68756d', fontWeight: 600, fontSize: 14 }}>{t.download}</span></>}
          </div>
        </div>
      </section>

      {/* ─── S03 · 服务政策（质保 / 配送 / 退换货 三栏网格） ─── */}
      <section id="service-policies" className="services-section services-section--tile" data-module-id="ALSVID-S03" style={{ padding: 'clamp(56px, 8vw, 88px) 24px', background: '#fafbfa', borderTop: '1px solid #edf2ee', borderBottom: '1px solid #edf2ee', scrollMarginTop: 80 }}>
        <div style={{ maxWidth: 1120, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <h2 style={{ fontSize: 'clamp(26px, 3.6vw, 36px)', fontWeight: 700, margin: '0 0 10px' }}>{t.s03Heading}</h2>
            <p style={{ fontSize: 15, color: '#667d70', margin: 0 }}>{t.s03Sub}</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: 32 }}>
            <div className="svc-tile svc-tile--policy" style={{ background: '#ffffff', border: '1px solid #e2e8e4', borderRadius: 20, padding: 32, boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <IconBadge name="shield" />
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 10px' }}>{t.p1Title}</h3>
              <p style={{ fontSize: 14, lineHeight: 1.7, color: '#56665c', margin: 0 }}>{t.p1Desc}</p>
            </div>
            <div className="svc-tile svc-tile--policy" style={{ background: '#ffffff', border: '1px solid #e2e8e4', borderRadius: 20, padding: 32, boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <IconBadge name="box" />
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 10px' }}>{t.p2Title}</h3>
              <p style={{ fontSize: 14, lineHeight: 1.7, color: '#56665c', margin: 0 }}>{t.p2Desc}</p>
            </div>
            <div className="svc-tile svc-tile--policy" style={{ background: '#ffffff', border: '1px solid #e2e8e4', borderRadius: 20, padding: 32, boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <IconBadge name="returns" />
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 10px' }}>{t.p3Title}</h3>
              <p style={{ fontSize: 14, lineHeight: 1.7, color: '#56665c', margin: 0 }}>{t.p3Desc}</p>
              {withdrawalPublished ? <Link href={`/${locale}/legal/widerrufsbelehrung`} className="svc-pill-link" style={{ display: 'inline-block', marginTop: 14, color: '#163826', fontWeight: 600, fontSize: 14 }}>{locale === 'zh' ? '查看撤销权说明 →' : locale === 'de' ? 'Widerrufsbelehrung ansehen →' : 'View withdrawal information →'}</Link> : <p style={{ margin: '14px 0 0', color: '#68756d', fontSize: 13 }}>{locale === 'zh' ? '撤销权说明尚未发布。' : locale === 'de' ? 'Die Widerrufsbelehrung ist noch nicht veröffentlicht.' : 'Withdrawal information is not yet published.'}</p>}
            </div>
          </div>
        </div>
      </section>

      {/* ─── S04 · 常见问题 FAQ（分类 Tabs 与手风琴） ─── */}
      <section id="faq" className="services-section services-faq" data-module-id="ALSVID-S04" style={{ padding: 'clamp(56px, 8vw, 88px) 24px', maxWidth: 840, margin: '0 auto', scrollMarginTop: 80 }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <h2 style={{ fontSize: 'clamp(26px, 3.6vw, 36px)', fontWeight: 700, margin: '0 0 10px' }}>{t.s04Heading}</h2>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 32 }}>
          {t.tabs.map((tab, idx) => (
            <button
              key={idx}
              type="button"
              className="svc-faq-tab" aria-pressed={activeTab === idx}
              onClick={() => { setActiveTab(idx); setOpenFaq(null); }}
              style={{
                padding: '8px 20px',
                borderRadius: 20,
                border: activeTab === idx ? '1px solid #163826' : '1px solid transparent',
                background: activeTab === idx ? '#edf5f0' : 'transparent',
                color: activeTab === idx ? '#163826' : '#5f6f66',
                fontWeight: activeTab === idx ? 700 : 500,
                fontSize: 14,
                cursor: 'pointer'
              }}
            >
              {tab}
            </button>
          ))}
        </div>
        <div style={{ display: 'grid', gap: 12 }}>
          {filteredFaqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="svc-faq-item" style={{ border: '1px solid #e2e8e4', borderRadius: 16, overflow: 'hidden' }}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`services-faq-panel-${idx}`}
                  id={`services-faq-button-${idx}`}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  style={{
                    width: '100%',
                    padding: '18px 20px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: isOpen ? '#f9fbf9' : '#ffffff',
                    border: 'none',
                    textAlign: 'left',
                    cursor: 'pointer'
                  }}
                >
                  <strong style={{ fontSize: 15, color: '#16281e' }}>{faq.q}</strong>
                  <span aria-hidden="true" style={{ fontSize: 18, color: '#7a8c82', marginLeft: 16 }}>{isOpen ? '−' : '+'}</span>
                </button>
                {isOpen && (
                  <div id={`services-faq-panel-${idx}`} role="region" aria-labelledby={`services-faq-button-${idx}`} style={{ padding: '16px 20px 20px', background: '#ffffff', fontSize: 14, lineHeight: 1.7, color: '#56665c', borderTop: '1px solid #f0f4f1' }}>
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ─── S05 · 联系与服务通道 ─── */}
      <section id="contact" className="services-section services-contact" data-module-id="ALSVID-S05" style={{ padding: 'clamp(56px, 8vw, 88px) 24px', background: '#0e1812', color: '#ffffff', scrollMarginTop: 80 }}>
        <div style={{ maxWidth: 1120, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <h2 style={{ fontSize: 'clamp(26px, 3.6vw, 36px)', fontWeight: 700, margin: '0 0 10px' }}>{t.s05Heading}</h2>
            <p style={{ fontSize: 15, color: 'rgba(255,255,255,0.7)', margin: 0 }}>{t.s05Sub}</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 24 }}>
            <div className="svc-tile svc-tile--dark" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 20, padding: 32 }}>
              <IconBadge name="chat" dark />
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 8px' }}>{t.c1Title}</h3>
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)', lineHeight: 1.6, margin: '0 0 20px' }}>{t.c1Desc}</p>
              {contactEmail ? <a href={`mailto:${contactEmail}`} className="svc-pill-link svc-pill-link--dark" style={{ color: '#9edb44', fontWeight: 600, fontSize: 14, textDecoration: 'none' }}>{t.c1Btn}</a> : <p role="status" style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13, margin: 0 }}>{t.c1Unavailable}</p>}
            </div>

            <div className="svc-tile svc-tile--dark" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 20, padding: 32 }}>
              <IconBadge name="pin" dark />
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 8px' }}>{t.c2Title}</h3>
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)', lineHeight: 1.6, margin: '0 0 20px' }}>{t.c2Desc}</p>
              <Link href={`/${locale}/dealers`} className="svc-pill-link svc-pill-link--dark" style={{ color: '#9edb44', fontWeight: 600, fontSize: 14, textDecoration: 'none' }}>{t.c2Btn}</Link>
            </div>

            <div className="svc-tile svc-tile--dark" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 20, padding: 32 }}>
              <IconBadge name="wrench" dark />
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 8px' }}>{t.c3Title}</h3>
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)', lineHeight: 1.6, margin: '0 0 20px' }}>{t.c3Desc}</p>
              <Link href={`/${locale}/account`} className="svc-pill-link svc-pill-link--dark" style={{ color: '#9edb44', fontWeight: 600, fontSize: 14, textDecoration: 'none' }}>{t.c3Btn}</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
