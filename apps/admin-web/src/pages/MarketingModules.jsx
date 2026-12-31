import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import MarketingReports from './MarketingReports.jsx';

// 市场部（原「营销中心」）：站外推广与品牌运营。
// 职责边界：市场部负责站外，商城运营 › SEO 与流量中心负责站内；
// 双方通过 UTM 参数（推广链接来源追踪参数）关联，不重复建设统计功能。

const MODULES = {
  overview: {
    title: '市场概览', sub: '推广总体情况 · 渠道表现 · 内容发布 · 品牌曝光',
    cards: [
      { title: '推广总体情况', items: ['各渠道投入与产出汇总（接入广告账户后自动汇总）', '站外引流到商城的访问量（通过 UTM 关联到 SEO 与流量中心）'] },
      { title: '内容发布情况', items: ['内容发布管理中的状态汇总：草稿 / 待审核 / 已审核 / 已发布 / 发布失败'] },
      { title: '品牌曝光情况', items: ['社交媒体粉丝与互动（接入平台授权后展示）', '品牌搜索热度（接入后展示）'] },
    ],
    note: '概览页只做汇总展示，不重复建设统计功能；外部渠道未授权时不填写占位数字。',
  },
  ads: {
    title: '站外推广', sub: '广告渠道投放与效果',
    cards: [
      { title: 'Google Ads 推广', items: ['账户授权后接入：花费、展示、点击、转化', '与商城成交数据通过 UTM 关联'] },
      { title: 'Facebook / Instagram 推广', items: ['账户授权后接入：广告系列表现、受众、素材效果'] },
      { title: 'YouTube 推广', items: ['视频广告表现与观看数据'] },
      { title: '其他推广渠道', items: ['联盟 / 比较 / 本地平台，按实际合作逐步登记'] },
    ],
    note: '广告账户和投放接口按实际授权情况接入；未授权的渠道明确显示「未授权」，不填 0。',
  },
  materials: {
    title: '营销素材', sub: '图片 · 视频 · 广告 · 社交 · 品牌',
    cards: [
      { title: '素材类型', items: ['图片素材 / 视频素材 / 广告素材 / 社交媒体素材 / 品牌宣传素材'] },
      { title: '分类与版本管理', items: ['按渠道 + 用途分类', '同一素材多尺寸版本（1:1 / 4:5 / 16:9 / Story）', '审批状态与使用记录'] },
    ],
    note: '素材文件继续使用统一对象存储（R2），市场部只做素材的组织与审批，不另建文件系统。',
  },
  ai: {
    title: 'AI 内容生成', sub: '多语言营销文案 · 术语保护 · 人工确认',
    cards: [
      { title: '多语言内容生成', items: ['支持中文原文一键生成英文（EN-US）与德文（DE）草稿', '品牌词/型号自动命中术语保护库，不被误翻译'] },
      { title: '人工审核闸门', items: ['当 TRANSLATE_PROVIDER 未接入真实引擎时仅产出占位对照文本，须人工审核校对'] },
    ],
    note: '三语营销文案直接复用服务端翻译记忆与术语保护能力，不把机翻未校对内容直接发布上线。',
  },
  channels: {
    title: '推广渠道管理', sub: '统一 UTM 推广链接规范 · 与商城转化漏斗自动串联',
    cards: [
      { title: 'UTM 参数与渠道归因规范', items: ['商城前台（ViewProduct / AddToCart / BeginCheckout）已支持自动抓取并记忆 UTM 参数', '所有外部渠道链接统一按小写连字符规范生成，防止同一渠道统计分裂'] },
    ],
    note: '市场部负责按规范生成带 UTM 的推广链接；商城「SEO 与流量中心 › 电商转化分析」自动归因统计。',
  },
  social: {
    title: '社交媒体管理', sub: 'Facebook · Instagram · YouTube',
    cards: [
      { title: '账号矩阵', items: ['各平台账号、粉丝数、最近发布（授权后自动同步）'] },
      { title: '互动与评论', items: ['评论与私信汇总，指派跟进人'] },
    ],
    note: '平台接口按实际授权接入；未授权平台只登记账号资料，不显示平台数据。',
  },
  publishing: {
    title: '内容发布管理', sub: '草稿 → 待审核 → 已审核 → 定时发布 → 已发布',
    cards: [
      { title: '发布状态机', items: ['内容草稿 / 待审核 / 已审核 / 定时发布 / 已发布 / 发布失败 / 发布记录', '每次状态变化留操作人与时间'] },
      { title: '定时发布', items: ['按平台最佳时间排队发布', '失败自动重试并记录原因'] },
    ],
    note: '站内官网专题页与活动 Banner 请直接使用「商城运营 › 页面管理」发布；外部社媒通道按授权逐个接入。',
  },
  brand: {
    title: '品牌推广', sub: '品牌资料 · 故事 · 活动 · 媒体',
    cards: [
      { title: '品牌资料', items: ['品牌故事（德语 / 英语 / 中文）、视觉规范、FAQ'] },
      { title: '品牌活动与媒体合作', items: ['活动档案与效果回顾', '媒体报道与合作记录'] },
    ],
    note: '品牌页线上发布统一走「商城运营 › 页面管理（/brand）」。',
  },
};

function cleanUtmToken(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9._-]/g, '').slice(0, 100);
}

function UtmBuilderCard() {
  const [baseUrl, setBaseUrl] = useState('https://www.alsvidbike.com/de/e-bikes');
  const [source, setSource] = useState('google');
  const [medium, setMedium] = useState('cpc');
  const [campaign, setCampaign] = useState('de_spring_launch');
  const [content, setContent] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  const builtUrl = (() => {
    try {
      const u = new URL(baseUrl);
      if (!['http:', 'https:'].includes(u.protocol)) return '';
      const s = cleanUtmToken(source);
      const m = cleanUtmToken(medium);
      const c = cleanUtmToken(campaign);
      const t = cleanUtmToken(content);
      if (s) u.searchParams.set('utm_source', s);
      if (m) u.searchParams.set('utm_medium', m);
      if (c) u.searchParams.set('utm_campaign', c);
      if (t) u.searchParams.set('utm_content', t);
      return u.toString();
    } catch {
      return '';
    }
  })();

  const offDomain = (() => { try { return !/(^|\.)alsvidbike\.com$/i.test(new URL(baseUrl).hostname); } catch { return false; } })();
  const copy = async () => {
    setCopyError('');
    if (!builtUrl) return;
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(builtUrl);
      setCopied(true); setTimeout(() => setCopied(false), 1800);
    } catch { setCopyError('复制失败，请手动选中上方链接复制。'); }
  };

  return <section className="card">
    <div className="card-title">UTM 推广链接生成器<span className="card-sub">可用工具 · 自动规范大小写并兼容商城埋点</span></div>
    <div className="form-grid">
      <label className="field"><span>目标落地页 URL</span><input value={baseUrl} onChange={e => setBaseUrl(e.target.value)} placeholder="https://www.alsvidbike.com/de/e-bikes" /></label>
      <label className="field"><span>utm_source（渠道）</span><input value={source} onChange={e => setSource(e.target.value)} placeholder="google / meta / youtube / newsletter" /></label>
      <label className="field"><span>utm_medium（媒介）</span><input value={medium} onChange={e => setMedium(e.target.value)} placeholder="cpc / social / video / email" /></label>
      <label className="field"><span>utm_campaign（活动名）</span><input value={campaign} onChange={e => setCampaign(e.target.value)} placeholder="de_launch_2026" /></label>
      <label className="field"><span>utm_content（素材位，选填）</span><input value={content} onChange={e => setContent(e.target.value)} placeholder="hero_video_v1" /></label>
    </div>
    <div className="row mt16" style={{ gap: 10, alignItems: 'center' }}>
      <code style={{ flex: 1, padding: '8px 10px', background: '#f4f4f1', borderRadius: 6, wordBreak: 'break-all' }}>{builtUrl || '请输入完整 http(s) 落地页链接'}</code>
      <button type="button" className="btn primary small" disabled={!builtUrl} onClick={copy}>{copied ? '已复制 ✓' : '复制推广链接'}</button>
    </div>
    {offDomain && builtUrl && <p className="error-text">非 alsvidbike.com 域名，UTM 可能无法回传。</p>}
    {copyError && <p className="error-text" role="alert">{copyError}</p>}
  </section>;
}

function MarketingCopyStudio({ user }) {
  const [status, setStatus] = useState(null);
  const [inputText, setInputText] = useState('超轻折叠碳纤维电助力自行车，适合城市通勤与周末郊游。');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [translations, setTranslations] = useState(null);
  const [statusError, setStatusError] = useState('');

  useEffect(() => {
    if (user?.role !== 'admin') return;
    api.layoutTranslateStatus().then(res => setStatus(res.data || res)).catch(e => setStatusError(e.message || '翻译引擎状态读取失败'));
  }, [user?.role]);

  const translate = async () => {
    const lines = inputText.split('\n').map(s => s.trim()).filter(Boolean);
    if (!lines.length || busy) return;
    setBusy(true); setError('');
    try {
      const res = await api.autoTranslateLayout({ strings: lines, targets: ['en', 'de'], existing: {} });
      setTranslations({ ...(res.data || res), sourceLines: lines });
    } catch (e) {
      setError(e.message || '文案生成失败');
    } finally {
      setBusy(false);
    }
  };

  if (user?.role !== 'admin') return <section className="card"><div className="card-title">三语营销文案生成</div><p className="hint">AI 文案生成仅管理员可操作（只读账号无生成权限）。</p></section>;
  return <section className="card">
    <div className="card-title">三语营销文案生成与术语校验<span className="card-sub">引擎：{status ? status.provider : '状态未知'}{status?.placeholder ? '（占位模式，需配 DEEPL/OPENAI 密钥）' : ''}</span></div>
    {statusError && <p className="error-text" role="alert">翻译引擎状态读取失败：{statusError}（不代表占位模式）</p>}
    <label className="field">
      <span>输入中文营销文案（每行一条）</span>
      <textarea rows={3} value={inputText} onChange={e => setInputText(e.target.value)} />
    </label>
    <div className="row mt16">
      <button type="button" className="btn primary small" disabled={busy || !inputText.trim()} onClick={translate}>{busy ? '生成中…' : '生成英文 / 德文草稿'}</button>
    </div>
    {error && <p className="error-text mt16">{error}</p>}
    {translations?.translations && <table className="table mt16">
      <thead><tr><th>中文原文</th><th>英文（EN-US）</th><th>德文（DE）</th></tr></thead>
      <tbody>{(translations.sourceLines || []).map(line => <tr key={line}>
        <td>{line}</td>
        <td>{translations.translations.en?.[line] || '—'}</td>
        <td>{translations.translations.de?.[line] || '—'}</td>
      </tr>)}</tbody>
    </table>}
  </section>;
}

export default function MarketingModule({ section, user }) {
  const meta = MODULES[section];
  if (!meta) return null;
  return <div className="shop-work">
    {['overview','channels'].includes(section) && user?.role==='admin' && <MarketingReports section={section} />}
    <section className="card">
      <div className="card-title">{meta.title}<span className="card-sub">{meta.sub}</span></div>
      {meta.cards.map(card => (
        <div key={card.title} className="mkt-card">
          <strong>{card.title}</strong>
          <ul className="term-list">{card.items.map(item => <li key={item}>{item}</li>)}</ul>
        </div>
      ))}
      <p className="hint">{meta.note}</p>
    </section>
    {section === 'channels' && <UtmBuilderCard />}
    {section === 'ai' && <MarketingCopyStudio user={user} />}
  </div>;
}
