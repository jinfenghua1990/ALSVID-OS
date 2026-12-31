'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { uuidv7 } from '@/lib/uuid';
import Link from 'next/link';
import type { Locale, PublicLocation } from '@/lib/alsvid-api';
import { LineIcon, type LineIconName } from '@/components/line-icon';

interface DealersViewProps {
  locale: Locale;
  portalUrl?: string;
  privacyPublished?: boolean;
}

const I18N = {
  zh: {
    heroEyebrow: 'GLOBAL DEALERS',
    heroTitle: 'ALSVID 全球经销商网络',
    heroLede: '了解如何在您的区域成为 ALSVID 官方合作伙伴；当前官网暂无可公开查询的授权网点。',
    btnBecomeDealer: '成为经销商 ↓',
    btnFindDealer: '查找经销商 ↓',

    advantagesHeading: '为什么与 ALSVID 携手',
    advantagesSub: '了解 ALSVID 的产品、合作方式与服务支持。',
    adv1Title: '产品与供应',
    adv1Desc: '了解整车、配件及供应合作。',
    adv2Title: '产品合作',
    adv2Desc: '了解产品系列和合作条件。',
    adv3Title: '区域合作',
    adv3Desc: '申请合作时可沟通所在地区和合作范围。',
    adv4Title: '技术与售后',
    adv4Desc: '了解产品技术资料及售后服务安排。',

    partnerHeading: '经销商合作中心',
    partnerSub: '无论是新伙伴申请入驻，还是已签约伙伴开展业务，均可由此开启',
    applyCardTitle: '申请合作',
    applyCardDesc: '欢迎拥有自行车、电动出行或高端户外生活方式经验的经营者加入 ALSVID 全球网络。',
    applyBtn: '申请合作 →',
    applyBtnClose: '收起申请表 ↑',
    applyFormTitle: '提交商业合作申请',
    applySuccess: '申请已成功提交。',
    partnershipType: '合作类型',
    partnershipRetail: '零售',
    partnershipDemo: '展示与试骑',
    partnershipService: '服务',
    partnershipMultiple: '多种合作',
    consentLabel: '我同意 ALSVID 使用上述信息处理并回复本次合作申请，并已阅读',
    privacyLink: '隐私政策（Datenschutz）',
    consentSuffix: '。',
    portalCardTitle: '经销商业务中心',
    portalCardDesc: '已签约合作伙伴专用系统。支持在线批量订货、物流跟踪、车辆 VIN 管理与对账。',
    portalBtn: '经销商登录 →',

    searchHeading: '全球经销商与服务中心查询',
    searchSub: '查找已授权公开的销售和服务网点。',
    filterAllCountries: '全部国家 / 地区',
    filterDE: '德国 (Deutschland)',
    filterAT: '奥地利 (Österreich)',
    searchPlaceholder: '输入城市或地址搜索…',
    noStoreNotice: '没有找到符合条件的网点。',
    resultsCount: (n: number) => `找到 ${n} 个网点`,
    noResultFor: (q: string) => `没有找到与「${q}」匹配的网点，请检查拼写或清除筛选后重试。`,
    clearFilters: '清除筛选',
    clearSearch: '清除搜索',
    noLocationsNotice: '目前没有可公开查询的授权网点。欢迎通过合作申请与我们联系。',
    bookTestRide: '预约到店试骑',
    showMap: '查看地图',
    hideMap: '收起地图',
    directions: '地图导航',
    storeStatus: '官方认证体验店',
  },
  de: {
    heroEyebrow: 'GLOBAL DEALERS',
    heroTitle: 'ALSVID Händlernetzwerk',
    heroLede: 'Informieren Sie sich über eine Partnerschaft in Ihrer Region; derzeit sind keine öffentlichen Standorte gelistet.',
    btnBecomeDealer: 'Händler werden ↓',
    btnFindDealer: 'Händler finden ↓',

    advantagesHeading: 'Ihre Vorteile als ALSVID Partner',
    advantagesSub: 'Informieren Sie sich über Produkte, Zusammenarbeit und Service.',
    adv1Title: 'Produkte und Versorgung',
    adv1Desc: 'Informieren Sie sich über Fahrräder, Zubehör und Liefermöglichkeiten.',
    adv2Title: 'Produktpartnerschaft',
    adv2Desc: 'Erfahren Sie mehr über das Sortiment und die Bedingungen einer Zusammenarbeit.',
    adv3Title: 'Regionale Zusammenarbeit',
    adv3Desc: 'Besprechen Sie Ihre Region und den möglichen Umfang der Zusammenarbeit.',
    adv4Title: 'Technik und Service',
    adv4Desc: 'Informieren Sie sich über technische Unterlagen und Serviceleistungen.',

    partnerHeading: 'Partner & Händler-Portal',
    partnerSub: 'Zugang für Bewerber und bestehende Vertriebspartner',
    applyCardTitle: 'Partnerschaft anfragen',
    applyCardDesc: 'Erweitern Sie Ihr Portfolio um leichte, smarte E-Bikes. Wir freuen uns auf Ihre Bewerbung.',
    applyBtn: 'Jetzt bewerben →',
    applyBtnClose: 'Formular schließen ↑',
    applyFormTitle: 'Händleranfrage einreichen',
    applySuccess: 'Vielen Dank! Ihre Anfrage wurde übermittelt.',
    partnershipType: 'Art der Partnerschaft',
    partnershipRetail: 'Einzelhandel',
    partnershipDemo: 'Präsentation und Probefahrten',
    partnershipService: 'Service',
    partnershipMultiple: 'Mehrere Arten',
    consentLabel: 'Ich stimme zu, dass ALSVID diese Angaben zur Bearbeitung und Beantwortung dieser Bewerbung verwendet, und habe die',
    privacyLink: 'Datenschutzerklärung',
    consentSuffix: ' gelesen.',
    portalCardTitle: 'B2B Händler-Portal',
    portalCardDesc: 'Für autorisierte Händler: Schnelle Sammelbestellungen, VIN-Zuweisung, Tracking und Rechnungen.',
    portalBtn: 'Händler-Login →',

    searchHeading: 'Händlersuche & Probefahrten',
    searchSub: 'Finden Sie zur Veröffentlichung freigegebene Verkaufs- und Servicestandorte.',
    filterAllCountries: 'Alle Länder / Regionen',
    filterDE: 'Deutschland',
    filterAT: 'Österreich',
    searchPlaceholder: 'Stadt oder Adresse eingeben…',
    noStoreNotice: 'Keine passenden Standorte gefunden.',
    resultsCount: (n: number) => n === 1 ? '1 Standort gefunden' : `${n} Standorte gefunden`,
    noResultFor: (q: string) => `Keine Standorte für „${q}“ gefunden. Bitte Schreibweise prüfen oder Filter zurücksetzen.`,
    clearFilters: 'Filter zurücksetzen',
    clearSearch: 'Suche löschen',
    noLocationsNotice: 'Derzeit sind keine autorisierten Standorte veröffentlicht. Kontaktieren Sie uns gern über die Partnerschaftsanfrage.',
    bookTestRide: 'Probefahrt anfragen',
    showMap: 'Karte anzeigen',
    hideMap: 'Karte schließen',
    directions: 'Route planen',
    storeStatus: 'Zertifizierter Store',
  },
  en: {
    heroEyebrow: 'GLOBAL DEALERS',
    heroTitle: 'ALSVID Global Dealer Network',
    heroLede: 'Explore partnership opportunities in your region; no public locations are currently listed.',
    btnBecomeDealer: 'Become a dealer ↓',
    btnFindDealer: 'Find a dealer ↓',

    advantagesHeading: 'Why Partner with ALSVID',
    advantagesSub: 'Explore ALSVID products, partnership opportunities and service support.',
    adv1Title: 'Products and supply',
    adv1Desc: 'Learn about bicycles, accessories and supply arrangements.',
    adv2Title: 'Product partnership',
    adv2Desc: 'Explore the product range and partnership terms.',
    adv3Title: 'Regional partnership',
    adv3Desc: 'Discuss your region and the scope of a potential partnership.',
    adv4Title: 'Technical and service support',
    adv4Desc: 'Learn about technical materials and service arrangements.',

    partnerHeading: 'Dealer Collaboration Center',
    partnerSub: 'Dedicated access for prospective applicants and certified retail partners',
    applyCardTitle: 'Apply for Partnership',
    applyCardDesc: 'Join our expanding network of premium bicycle dealers and mobility specialists across Europe.',
    applyBtn: 'Apply now →',
    applyBtnClose: 'Hide application form ↑',
    applyFormTitle: 'Submit Partnership Application',
    applySuccess: 'Your application has been submitted.',
    partnershipType: 'Partnership type',
    partnershipRetail: 'Retail',
    partnershipDemo: 'Display and test rides',
    partnershipService: 'Service',
    partnershipMultiple: 'Multiple types',
    consentLabel: 'I agree that ALSVID may use these details to process and respond to this application, and I have read the',
    privacyLink: 'privacy policy (Datenschutz)',
    consentSuffix: '.',
    portalCardTitle: 'B2B Dealer Center',
    portalCardDesc: 'Direct portal for certified dealers: bulk orders, logistics tracking, VIN allocation, and billing.',
    portalBtn: 'Dealer sign in →',

    searchHeading: 'Find Authorized Dealers & Showrooms',
    searchSub: 'Find authorized sales and service locations.',
    filterAllCountries: 'All Countries / Regions',
    filterDE: 'Germany',
    filterAT: 'Austria',
    searchPlaceholder: 'Enter city or address…',
    noStoreNotice: 'No matching locations found.',
    resultsCount: (n: number) => n === 1 ? '1 location found' : `${n} locations found`,
    noResultFor: (q: string) => `No locations match “${q}”. Check the spelling or clear the filters and try again.`,
    clearFilters: 'Clear filters',
    clearSearch: 'Clear search',
    noLocationsNotice: 'No authorized locations are currently published. Contact us through the partnership application.',
    bookTestRide: 'Book Test Ride',
    showMap: 'Show map',
    hideMap: 'Hide map',
    directions: 'Directions',
    storeStatus: 'Certified Store',
  },
};

// 后端公开网点目前只接受 DE/AT；其余为将来扩围时的显示名，未知代码原样显示。
const COUNTRY_NAMES: Record<string, Record<Locale, string>> = {
  CH: { zh: '瑞士', de: 'Schweiz', en: 'Switzerland' },
  NL: { zh: '荷兰', de: 'Niederlande', en: 'Netherlands' },
  FR: { zh: '法国', de: 'Frankreich', en: 'France' },
  BE: { zh: '比利时', de: 'Belgien', en: 'Belgium' },
  LU: { zh: '卢森堡', de: 'Luxemburg', en: 'Luxembourg' },
  PL: { zh: '波兰', de: 'Polen', en: 'Poland' },
  CZ: { zh: '捷克', de: 'Tschechien', en: 'Czechia' },
  DK: { zh: '丹麦', de: 'Dänemark', en: 'Denmark' },
};

export function DealersView({ locale, portalUrl = '', privacyPublished = false }: DealersViewProps) {
  const t = I18N[locale] || I18N.de;

  // D02 筛选交互状态
  const [selectedCountry, setSelectedCountry] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [locations, setLocations] = useState<PublicLocation[]>([]);
  const [locationsState, setLocationsState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [mapLocationId, setMapLocationId] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    Promise.all(['sales', 'service'].map(async capability => {
      const response = await fetch(`/api/public/dealer-locations?capability=${capability}`, { signal: controller.signal });
      if (!response.ok) throw new Error('Locations unavailable');
      const result = await response.json();
      if (!Array.isArray(result.data)) throw new Error('Invalid locations');
      return result.data as PublicLocation[];
    })).then(groups => {
      setLocations([...new Map(groups.flat().map(location => [location.id, location])).values()]);
      setLocationsState('ready');
    }).catch(() => { if (active) setLocationsState('error'); }).finally(() => window.clearTimeout(timeout));
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, []);

  // D04 申请合作表单展开与提交状态
  const [showApplyForm, setShowApplyForm] = useState(false);
  const applyPanelRef = useRef<HTMLDivElement>(null);
  // Datenschutz 同意默认未勾选，须申请人主动勾选后才能提交（合规，禁止预勾选）。
  const [applyConsent, setApplyConsent] = useState(false);
  const [partnershipType, setPartnershipType] = useState('retail');
  const [applyBusy, setApplyBusy] = useState(false);

  // 表单展开后自动滚动到表单顶部；桌面端顺带聚焦第一个字段，移动端不弹键盘。
  useEffect(() => {
    if (!showApplyForm) return;
    const panel = applyPanelRef.current;
    if (!panel) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    panel.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    if (!window.matchMedia('(pointer: fine)').matches) return;
    const timer = window.setTimeout(() => {
      panel.querySelector<HTMLInputElement>('input, select, textarea')?.focus({ preventScroll: true });
    }, reduced ? 0 : 400);
    return () => window.clearTimeout(timer);
  }, [showApplyForm]);
  const applyRequest = useRef<{ id: string; payload: string } | null>(null);
  const [applySuccess, setApplySuccess] = useState(false);
  const [applyError, setApplyError] = useState('');
  const [applyForm, setApplyForm] = useState({
    companyName: '',
    country: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
    note: '',
  });

  // 国家下拉只列实际有公开网点的国家，与页面宣称/真实网点一致，不预置无网点国家。
  const countryOptions = useMemo(
    () => [...new Set(locations.map((store) => store.country))].sort(),
    [locations],
  );
  const countryLabel = (code: string) =>
    code === 'DE' ? t.filterDE : code === 'AT' ? t.filterAT : (COUNTRY_NAMES[code]?.[locale] ?? code);

  useEffect(() => {
    if (locationsState === 'ready' && selectedCountry !== 'ALL' && !countryOptions.includes(selectedCountry)) {
      setSelectedCountry('ALL');
    }
  }, [locationsState, countryOptions, selectedCountry]);

  const filteredStores = useMemo(() => {
    return locations.filter((store) => {
      const matchCountry = selectedCountry === 'ALL' || store.country === selectedCountry;
      const q = searchQuery.trim().toLowerCase();
      const matchQuery =
        !q ||
        store.city.toLowerCase().includes(q) ||
        store.name.toLowerCase().includes(q) ||
        store.address.toLowerCase().includes(q);
      return matchCountry && matchQuery;
    });
  }, [locations, selectedCountry, searchQuery]);

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (applyBusy || applySuccess || !applyConsent) return;
    setApplyBusy(true);
    setApplyError('');
    try {
      const trimmed = Object.fromEntries(Object.entries(applyForm).map(([k, v]) => [k, v.trim()])) as typeof applyForm;
      const payload = JSON.stringify({ ...trimmed, partnershipType, locale });
      if (!applyRequest.current || applyRequest.current.payload !== payload) {
        applyRequest.current = { id: uuidv7(), payload };
      }
      const res = await fetch('/api/dealer-applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...trimmed,
          id: applyRequest.current.id,
          // 同意时间由服务端落库（consent_at），作为 Datenschutz 同意凭证。
          formMetadata: { partnershipType, locale, consent: true },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error('submission failed');
      setApplySuccess(true);
    } catch {
      // 服务端错误是中文内部文案，不直接展示给德/英访客。
      setApplyError(locale === 'zh' ? '提交失败，请核对填写内容后重试。' : locale === 'de' ? 'Die Bewerbung konnte nicht gesendet werden. Bitte prüfen Sie Ihre Angaben und versuchen Sie es erneut.' : 'Your application could not be sent. Please check your details and try again.');
    } finally {
      setApplyBusy(false);
    }
  };

  return (
    <div className="dealers-page story-page" style={{ color: 'var(--color-text, #141a17)' }}>
      {/* ─── D01 · 首屏主视觉 ─── */}
      <section
        data-module-id="ALSVID-D01"
        className="dealer-hero story-hero"
        style={{
          position: 'relative',
          minHeight: 'min(78vh, 640px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          background: 'radial-gradient(ellipse at center, #1f2824 0%, #0d1210 100%)',
          color: '#ffffff',
          padding: '80px 24px',
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        <div className="dealer-hero__photo" aria-hidden="true" />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'url(/alsvid-icon.png) no-repeat center 30%',
            backgroundSize: 'contain',
            opacity: 0.03,
            pointerEvents: 'none',
          }}
        />

        <div style={{ maxWidth: 840, position: 'relative', zIndex: 2 }}>
          <p
            style={{
              letterSpacing: '0.24em',
              fontSize: 13,
              fontWeight: 600,
              color: '#9edb44',
              marginBottom: 16,
              textTransform: 'uppercase',
            }}
          >
            {t.heroEyebrow}
          </p>
          <h1
            style={{
              fontSize: 'clamp(32px, 5vw, 56px)',
              fontWeight: 800,
              lineHeight: 1.15,
              margin: '0 0 20px',
              letterSpacing: '-0.02em',
            }}
          >
            {t.heroTitle}
          </h1>
          <p
            style={{
              fontSize: 'clamp(16px, 2vw, 19px)',
              color: 'rgba(255, 255, 255, 0.78)',
              lineHeight: 1.6,
              margin: '0 auto',
              maxWidth: 680,
            }}
          >
            {t.heroLede}
          </p>
          <div className="story-hero__actions">
            <a className="story-cta" href="#dealer-search">{t.btnFindDealer}</a>
            <a className="story-cta story-cta--glass" href="#dealer-partner">{t.btnBecomeDealer}</a>
          </div>
        </div>
      </section>

      {/* ─── D03 · 经销商合作优势（保持不变） ─── */}
      <section className="dealer-section" data-module-id="ALSVID-D03" style={{ padding: 'clamp(56px, 8vw, 88px) 24px', background: 'var(--color-surface, #ffffff)' }}>
        <div style={{ maxWidth: 1180, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <p style={{ letterSpacing: '0.16em', fontSize: 13, fontWeight: 600, color: '#2e694e', marginBottom: 8 }}>
              COOPERATION ADVANTAGES
            </p>
            <h2 style={{ fontSize: 'clamp(26px, 3.5vw, 38px)', fontWeight: 700, margin: '0 0 12px' }}>
              {t.advantagesHeading}
            </h2>
            <p style={{ fontSize: 16, color: 'var(--color-text-muted, #6b7280)', margin: 0 }}>
              {t.advantagesSub}
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))',
              gap: 28,
            }}
          >
            {[
              { title: t.adv1Title, desc: t.adv1Desc, icon: 'bolt' as LineIconName },
              { title: t.adv2Title, desc: t.adv2Desc, icon: 'gem' as LineIconName },
              { title: t.adv3Title, desc: t.adv3Desc, icon: 'shield' as LineIconName },
              { title: t.adv4Title, desc: t.adv4Desc, icon: 'wrench' as LineIconName },
            ].map((adv, i) => (
              <div
                key={i}
                className="dealer-adv-tile"
                style={{
                  padding: '36px 28px',
                  borderRadius: 20,
                  background: '#f7f7f3',
                  border: '1px solid var(--color-border, #e5e7eb)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                }}
              >
                <span style={{ width: 52, height: 52, borderRadius: 16, background: '#f0f0ec', color: '#163826', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><LineIcon name={adv.icon} size={26} /></span>
                <h3 style={{ fontSize: 19, fontWeight: 700, margin: 0 }}>{adv.title}</h3>
                <p style={{ fontSize: 14, color: 'var(--color-text-muted, #4b5563)', lineHeight: 1.65, margin: 0 }}>
                  {adv.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── D04 · 经销商合作中心（承接「成为经销商 ↓」） ─── */}
      <section
        id="dealer-partner"
        className="dealer-section dealer-partner"
        data-module-id="ALSVID-D04"
        style={{
          padding: 'clamp(56px, 8vw, 88px) 24px',
          background: 'radial-gradient(ellipse at bottom, #141a17 0%, #0d1217 100%)',
          color: '#ffffff',
          scrollMarginTop: '80px',
        }}
      >
        <div style={{ maxWidth: 1080, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 52 }}>
            <p style={{ letterSpacing: '0.16em', fontSize: 13, fontWeight: 600, color: '#9edb44', marginBottom: 8 }}>
              DEALER COLLABORATION CENTER
            </p>
            <h2 style={{ fontSize: 'clamp(26px, 3.5vw, 40px)', fontWeight: 800, margin: '0 0 12px' }}>
              {t.partnerHeading}
            </h2>
            <p style={{ fontSize: 16, color: 'rgba(255, 255, 255, 0.72)', margin: 0 }}>
              {t.partnerSub}
            </p>
          </div>

          {/* 两个核心业务入口卡片 */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
              gap: 28,
              marginBottom: showApplyForm ? 40 : 0,
            }}
          >
            {/* 入口 ①：申请合作 */}
            <div
              className="dealer-entry-tile"
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: 20,
                padding: '40px 32px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <span style={{ width: 56, height: 56, borderRadius: 16, background: 'rgba(255,255,255,0.1)', color: '#b8e986', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}><LineIcon name="handshake" size={28} /></span>
                <h3 style={{ fontSize: 24, fontWeight: 700, margin: '0 0 12px' }}>{t.applyCardTitle}</h3>
                <p style={{ fontSize: 15, color: 'rgba(255, 255, 255, 0.7)', lineHeight: 1.6, margin: '0 0 24px' }}>
                  {t.applyCardDesc}
                </p>
              </div>
              <button
                type="button"
                aria-expanded={showApplyForm}
                aria-controls="dealer-apply-panel"
                onClick={() => setShowApplyForm((prev) => !prev)}
                style={{
                  background: '#2e694e',
                  color: '#ffffff',
                  border: 0,
                  borderRadius: 999,
                  padding: '14px 24px',
                  fontSize: 15,
                  fontWeight: 600,
                  cursor: 'pointer',
                  textAlign: 'center',
                  transition: 'background 0.2s',
                }}
              >
                {showApplyForm ? t.applyBtnClose : t.applyBtn}
              </button>
            </div>

            {/* 入口 ②：经销商登录 */}
            <div
              className="dealer-entry-tile"
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: 20,
                padding: '40px 32px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <span style={{ width: 56, height: 56, borderRadius: 16, background: 'rgba(255,255,255,0.1)', color: '#b8e986', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}><LineIcon name="lock" size={28} /></span>
                <h3 style={{ fontSize: 24, fontWeight: 700, margin: '0 0 12px' }}>{t.portalCardTitle}</h3>
                <p style={{ fontSize: 15, color: 'rgba(255, 255, 255, 0.7)', lineHeight: 1.6, margin: '0 0 24px' }}>
                  {t.portalCardDesc}
                </p>
              </div>
              {portalUrl ? <a
                href={portalUrl}
                style={{
                  display: 'block',
                  background: 'rgba(255, 255, 255, 0.12)',
                  color: '#ffffff',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  borderRadius: 999,
                  padding: '14px 24px',
                  fontSize: 15,
                  fontWeight: 600,
                  textAlign: 'center',
                  textDecoration: 'none',
                  transition: 'background 0.2s',
                }}
              >
                {t.portalBtn}
              </a> : <p role="status">{locale === 'zh' ? '经销商登录入口暂不可用' : locale === 'de' ? 'Händler-Login derzeit nicht verfügbar' : 'Dealer sign-in is temporarily unavailable'}</p>}
            </div>
          </div>

          {/* 在线申请合作表单展开区 */}
          {showApplyForm && (
            <div
              id="dealer-apply-panel"
              ref={applyPanelRef}
              className="dealer-apply-panel"
              style={{
                background: 'rgba(255, 255, 255, 0.07)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                borderRadius: 20,
                padding: '44px 36px',
                animation: 'fadeIn 0.3s ease-in-out',
                scrollMarginTop: '88px',
              }}
            >
              <h3 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 24px', textAlign: 'center' }}>
                {t.applyFormTitle}
              </h3>

              {applySuccess ? (
                <div
                  style={{
                    padding: '32px 20px',
                    textAlign: 'center',
                    background: 'rgba(158, 219, 68, 0.14)',
                    borderRadius: 12,
                    border: '1px solid rgba(158, 219, 68, 0.45)',
                    color: '#9edb44',
                  }}
                >
                  <p role="status" style={{ fontSize: 18, fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}><LineIcon name="check" size={22} />{t.applySuccess}</p>
                </div>
              ) : (
                <form onSubmit={handleApplySubmit} style={{ display: 'grid', gap: 18 }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: 16,
                    }}
                  >
                    <div>
                      <label htmlFor="dealer-apply-companyName" style={{ display: 'block', fontSize: 13, marginBottom: 6, opacity: 0.85 }}>
                        {locale === 'zh' ? '企业名称 *' : locale === 'de' ? 'Unternehmen *' : 'Company Name *'}
                      </label>
                      <input
                        required
                        type="text"
                        id="dealer-apply-companyName" autoComplete="organization" maxLength={160} value={applyForm.companyName}
                        onChange={(e) => setApplyForm({ ...applyForm, companyName: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '12px 14px',
                          borderRadius: 12,
                          background: 'rgba(0, 0, 0, 0.4)',
                          border: '1px solid rgba(255, 255, 255, 0.25)',
                          color: '#fff',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="dealer-apply-country" style={{ display: 'block', fontSize: 13, marginBottom: 6, opacity: 0.85 }}>
                        {locale === 'zh' ? '所在国家 / 地区 *' : locale === 'de' ? 'Land / Region *' : 'Country / Region *'}
                      </label>
                      <input
                        required
                        type="text"
                        id="dealer-apply-country" autoComplete="country-name" maxLength={100} value={applyForm.country}
                        onChange={(e) => setApplyForm({ ...applyForm, country: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '12px 14px',
                          borderRadius: 12,
                          background: 'rgba(0, 0, 0, 0.4)',
                          border: '1px solid rgba(255, 255, 255, 0.25)',
                          color: '#fff',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: 16,
                    }}
                  >
                    <div>
                      <label htmlFor="dealer-apply-contactName" style={{ display: 'block', fontSize: 13, marginBottom: 6, opacity: 0.85 }}>
                        {locale === 'zh' ? '联系人姓名 *' : locale === 'de' ? 'Ansprechpartner *' : 'Contact Person *'}
                      </label>
                      <input
                        required
                        type="text"
                        id="dealer-apply-contactName" autoComplete="name" maxLength={120} value={applyForm.contactName}
                        onChange={(e) => setApplyForm({ ...applyForm, contactName: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '12px 14px',
                          borderRadius: 12,
                          background: 'rgba(0, 0, 0, 0.4)',
                          border: '1px solid rgba(255, 255, 255, 0.25)',
                          color: '#fff',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="dealer-apply-contactEmail" style={{ display: 'block', fontSize: 13, marginBottom: 6, opacity: 0.85 }}>
                        {locale === 'zh' ? '商务邮箱 *' : locale === 'de' ? 'Geschäftliche E-Mail *' : 'Business Email *'}
                      </label>
                      <input
                        required
                        type="email"
                        id="dealer-apply-contactEmail" autoComplete="email" maxLength={254} value={applyForm.contactEmail}
                        onChange={(e) => setApplyForm({ ...applyForm, contactEmail: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '12px 14px',
                          borderRadius: 12,
                          background: 'rgba(0, 0, 0, 0.4)',
                          border: '1px solid rgba(255, 255, 255, 0.25)',
                          color: '#fff',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 13, marginBottom: 6, opacity: 0.85 }}>
                      {locale === 'zh' ? '联系电话 *' : locale === 'de' ? 'Telefonnummer *' : 'Contact phone *'}
                      <input required type="tel" inputMode="tel" autoComplete="tel" minLength={3} maxLength={80} value={applyForm.contactPhone}
                        onChange={(e) => setApplyForm({ ...applyForm, contactPhone: e.target.value })}
                        style={{ display: 'block', width: '100%', marginTop: 6, padding: '12px 14px', borderRadius: 12, background: 'rgba(0, 0, 0, 0.4)', border: '1px solid rgba(255, 255, 255, 0.25)', color: '#fff', boxSizing: 'border-box' }} />
                    </label>
                  </div>

                  <div>
                    <label htmlFor="dealer-apply-note" style={{ display: 'block', fontSize: 13, marginBottom: 6, opacity: 0.85 }}>
                      {locale === 'zh' ? '合作诉求与门店现状（可选）' : locale === 'de' ? 'Nachricht / Portfolio (optional)' : 'Message / Current Business (optional)'}
                    </label>
                    <textarea
                      id="dealer-apply-note"
                      maxLength={2000}
                      rows={3}
                      value={applyForm.note}
                      onChange={(e) => setApplyForm({ ...applyForm, note: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '12px 14px',
                        borderRadius: 12,
                        background: 'rgba(0, 0, 0, 0.4)',
                        border: '1px solid rgba(255, 255, 255, 0.25)',
                        color: '#fff',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>

                  <div>
                    <label htmlFor="dealer-apply-partnershipType" style={{ display: 'block', fontSize: 13, marginBottom: 6, opacity: 0.85 }}>
                      {t.partnershipType}
                    </label>
                    <select
                      id="dealer-apply-partnershipType"
                      value={partnershipType}
                      onChange={(e) => setPartnershipType(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '12px 14px',
                        borderRadius: 12,
                        background: 'rgba(0, 0, 0, 0.4)',
                        border: '1px solid rgba(255, 255, 255, 0.25)',
                        color: '#fff',
                        boxSizing: 'border-box',
                      }}
                    >
                      <option value="retail">{t.partnershipRetail}</option>
                      <option value="demo">{t.partnershipDemo}</option>
                      <option value="service">{t.partnershipService}</option>
                      <option value="multiple">{t.partnershipMultiple}</option>
                    </select>
                  </div>

                  <label className="dealer-apply-consent" style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 14, lineHeight: 1.6, cursor: 'pointer' }}>
                    <input
                      required
                      type="checkbox"
                      checked={applyConsent}
                      onChange={(e) => setApplyConsent(e.target.checked)}
                    />
                    <span>
                      {t.consentLabel}{' '}
                      {privacyPublished ? (
                        <Link href={`/${locale}/legal/datenschutz`} target="_blank" rel="noreferrer" style={{ color: '#9edb44', textDecoration: 'underline' }}>
                          {t.privacyLink}
                        </Link>
                      ) : t.privacyLink}
                      {t.consentSuffix}
                    </span>
                  </label>

                  {applyError && (
                    <p role="alert" style={{ color: '#fca5a5', fontSize: 14, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}><LineIcon name="warning" size={18} />{applyError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={applyBusy || !applyConsent}
                    style={{
                      background: '#2e694e',
                      color: '#ffffff',
                      border: 0,
                      borderRadius: 999,
                      padding: '14px',
                      fontSize: 15,
                      fontWeight: 600,
                      cursor: 'pointer',
                      marginTop: 8,
                    }}
                  >
                    {applyBusy ? (locale === 'zh' ? '正在提交…' : locale === 'de' ? 'Wird gesendet…' : 'Sending…') : (locale === 'zh' ? '立即提交申请' : locale === 'de' ? 'Bewerbung absenden' : 'Submit Application')}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ─── D02 · 全球经销商查询（承接「查找经销商 ↓」） ─── */}
      <section
        id="dealer-search"
        className="dealer-section dealer-search"
        data-module-id="ALSVID-D02"
        style={{
          padding: 'clamp(56px, 8vw, 88px) 24px',
          background: 'var(--color-surface, #ffffff)',
          scrollMarginTop: '80px',
        }}
      >
        <div style={{ maxWidth: 1180, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <p style={{ letterSpacing: '0.16em', fontSize: 13, fontWeight: 600, color: '#2e694e', marginBottom: 8 }}>
              GLOBAL SHOWROOMS & CENTERS
            </p>
            <h2 style={{ fontSize: 'clamp(26px, 3.5vw, 38px)', fontWeight: 800, margin: '0 0 12px' }}>
              {t.searchHeading}
            </h2>
            <p style={{ fontSize: 16, color: 'var(--color-text-muted, #6b7280)', margin: 0 }}>
              {t.searchSub}
            </p>
          </div>

          {/* 筛选与搜索工具条 */}
          <div
            className="dealer-searchbar"
            style={{
              display: 'flex',
              gap: 16,
              maxWidth: 720,
              margin: '0 auto 48px',
              flexWrap: 'wrap',
            }}
          >
            <select
              aria-label={t.filterAllCountries}
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              style={{
                padding: '12px 18px',
                borderRadius: 999,
                border: '1px solid var(--color-border, #d1d5db)',
                background: 'var(--color-surface, #ffffff)',
                fontSize: 14,
                fontWeight: 500,
                cursor: 'pointer',
                flex: '0 0 220px',
              }}
            >
              <option value="ALL">{t.filterAllCountries}</option>
              {countryOptions.map((code) => (
                <option key={code} value={code}>{countryLabel(code)}</option>
              ))}

            </select>

            <div className="dealer-search-input" style={{ position: 'relative', flex: '1 1 280px', display: 'flex' }}>
              <input
                type="search"
                aria-label={t.searchPlaceholder}
                placeholder={t.searchPlaceholder}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  flex: '1 1 auto',
                  width: '100%',
                  padding: '12px 48px 12px 18px',
                  borderRadius: 999,
                  border: '1px solid var(--color-border, #d1d5db)',
                  fontSize: 14,
                  boxSizing: 'border-box',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="dealer-search-clear"
                  aria-label={t.clearSearch}
                  onClick={() => setSearchQuery('')}
                >
                  ×
                </button>
              )}
            </div>
          </div>

          {locationsState === 'ready' && locations.length > 0 && (
            <p role="status" aria-live="polite" style={{ textAlign: 'center', fontSize: 14, color: 'var(--color-text-muted, #6b7280)', margin: '-28px 0 28px' }}>
              {t.resultsCount(filteredStores.length)}
            </p>
          )}

          {/* 门店网点平铺列表 */}
          {locationsState !== 'ready' ? <p role="status">{locationsState === 'loading' ? (locale === 'zh' ? '正在加载网点…' : locale === 'de' ? 'Standorte werden geladen…' : 'Loading locations…') : (locale === 'zh' ? '暂时无法获取网点，请稍后重试。' : locale === 'de' ? 'Standorte sind vorübergehend nicht verfügbar.' : 'Locations are temporarily unavailable.')}</p> : locations.length === 0 ? (
            <div
              className="dealer-empty"
              style={{
                textAlign: 'center',
                padding: '64px 20px',
                background: 'var(--color-background, #f9fafb)',
                borderRadius: 16,
                border: '1px dashed var(--color-border, #d1d5db)',
              }}
            >
              <p style={{ fontSize: 16, color: 'var(--color-text-muted, #6b7280)', margin: '0 0 20px' }}>
                {t.noLocationsNotice}
              </p>
              <a
                href="#dealer-partner"
                onClick={(e) => {
                  e.preventDefault();
                  if (showApplyForm) {
                    applyPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  } else {
                    setShowApplyForm(true);
                  }
                }}
                style={{ display: 'inline-block', background: '#141a17', color: '#ffffff', padding: '12px 24px', borderRadius: 24, fontSize: 14, fontWeight: 600, textDecoration: 'none' }}
              >
                {t.applyBtn}
              </a>
            </div>
          ) : filteredStores.length > 0 ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))',
                gap: 24,
              }}
            >
              {filteredStores.map((store) => (
                <article
                  key={store.id}
                  className="dealer-store-tile"
                  style={{
                    padding: '30px',
                    borderRadius: 16,
                    border: '1px solid var(--color-border, #e5e7eb)',
                    background: 'var(--color-surface, #ffffff)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          background: 'rgba(46, 105, 78, 0.1)',
                          color: '#2e694e',
                          padding: '4px 10px',
                          borderRadius: 20,
                        }}
                      >
                        {store.sales && store.service ? (locale === 'zh' ? '销售与服务' : locale === 'de' ? 'Verkauf & Service' : 'Sales & service') : store.sales ? (locale === 'zh' ? '销售' : locale === 'de' ? 'Verkauf' : 'Sales') : (locale === 'zh' ? '服务' : 'Service')}
                      </span>
                      <span style={{ fontSize: 13, color: 'var(--color-text-muted, #6b7280)' }}>
                        {countryLabel(store.country)}
                      </span>
                    </div>

                    <h3 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 10px' }}>{store.name}</h3>
                    <p style={{ fontSize: 14, color: 'var(--color-text-muted, #4b5563)', lineHeight: 1.5, margin: '0 0 8px' }}>
                      {store.city} · {countryLabel(store.country)}
                    </p>
                    <p style={{ fontSize: 14, color: 'var(--color-text-muted, #4b5563)', lineHeight: 1.5, margin: '0 0 8px' }}>
                      <span style={{ display: 'inline-flex', verticalAlign: '-3px', marginRight: 6 }}><LineIcon name="pin" size={16} /></span>{store.address}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 16, borderTop: '1px solid var(--color-border, #f3f4f6)' }}>
                    <Link
                      href={`/${locale}/test-ride?locationId=${encodeURIComponent(store.id)}`}
                      style={{
                        padding: '10px 16px',
                        borderRadius: 999,
                        fontSize: 13,
                        fontWeight: 600,
                        background: '#141a17',
                        color: '#ffffff',
                        textDecoration: 'none',
                      }}
                    >
                      {t.bookTestRide}
                    </Link>
                    <a
                      href={`https://maps.google.com/?q=${encodeURIComponent(`${store.name}, ${store.address}, ${store.city}, ${store.country}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        padding: '10px 16px',
                        borderRadius: 999,
                        fontSize: 13,
                        fontWeight: 600,
                        border: '1px solid var(--color-border, #d1d5db)',
                        color: 'var(--color-text, #141a17)',
                        textDecoration: 'none',
                      }}
                    >
                      {t.directions} ↗
                    </a>
                    <button
                      type="button"
                      aria-expanded={mapLocationId === store.id}
                      onClick={() => setMapLocationId(current => current === store.id ? '' : store.id)}
                      style={{
                        padding: '10px 16px',
                        borderRadius: 999,
                        fontSize: 13,
                        fontWeight: 600,
                        border: '1px solid var(--color-border, #d1d5db)',
                        color: 'var(--color-text, #141a17)',
                        background: 'var(--color-surface, #ffffff)',
                        cursor: 'pointer',
                      }}
                    >
                      {mapLocationId === store.id ? t.hideMap : t.showMap}
                    </button>
                  </div>
                  {mapLocationId === store.id && <iframe
                    title={`${t.showMap}: ${store.name}`}
                    src={`https://maps.google.com/maps?output=embed&q=${encodeURIComponent(`${store.name}, ${store.address}, ${store.city}, ${store.country}`)}`}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    style={{ width: '100%', height: 280, border: 0, borderRadius: 12, marginTop: 16 }}
                  />}
                </article>
              ))}
            </div>
          ) : (
            <div
              className="dealer-empty"
              style={{
                textAlign: 'center',
                padding: '64px 20px',
                background: 'var(--color-background, #f9fafb)',
                borderRadius: 16,
                border: '1px dashed var(--color-border, #d1d5db)',
              }}
            >
              <p role="status" style={{ fontSize: 16, color: 'var(--color-text-muted, #6b7280)', margin: '0 0 20px' }}>
                {searchQuery.trim()
                  ? t.noResultFor(searchQuery.trim())
                  : selectedCountry !== 'ALL'
                    ? `${t.noStoreNotice} (${countryLabel(selectedCountry)})`
                    : t.noStoreNotice}
              </p>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="dealer-clear-filters"
                  onClick={() => { setSearchQuery(''); setSelectedCountry('ALL'); }}
                >
                  {t.clearFilters}
                </button>
                <Link
                  href={`/${locale}/test-ride`}
                  style={{
                    display: 'inline-block',
                    background: '#141a17',
                    color: '#ffffff',
                    padding: '12px 24px',
                    borderRadius: 24,
                    fontSize: 14,
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  {t.bookTestRide}
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
