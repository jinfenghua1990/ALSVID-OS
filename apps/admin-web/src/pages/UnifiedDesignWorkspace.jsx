import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { modulesFor, DESIGN_LOCALES, DESIGN_DEVICES, shellState, homepageFocusAliases, pageModulePublicationState } from './design-module-registry.js';
import FooterModuleEditor from './FooterModuleEditor.jsx';
import ShellReleaseReview from './ShellReleaseReview.jsx';
import CmsHomeReleaseReview from './CmsHomeReleaseReview.jsx';
import CmsPublicationNotice from './CmsPublicationNotice.jsx';
import CmsVersionHistory from './CmsVersionHistory.jsx';
import './unified-design.css';

const pages = [['home', '首页'], ['list', '商品列表'], ['detail', '商品详情'], ['transaction', '统一交易页']];

const MODULE_ICONS = {
  'ALSVID-G01': '📢',
  'ALSVID-G02': '🧭',
  'ALSVID-G03': '🚲',
  'ALSVID-H01': '⭐',
  'ALSVID-H02': '🚲',
  'ALSVID-H03': '📐',
  'ALSVID-H04': '📖',
  'ALSVID-G04': '⚓',
  'ALSVID-L01': '🗂️',
  'ALSVID-L02': '🚲',
  'ALSVID-L03': '🎒',
  'ALSVID-L04': '🛠️',
  'ALSVID-L05': '⚖️',
};

// 动态解析前台访问 Origin（避免 127.0.0.1 在局域网 IP 下被浏览器拦截）

export const MODULE_SPECS = {
  "ALSVID-H01": {
    code: "H01",
    title: "首页首屏",
    role: "保留现有 A1 ULTRA 首屏素材与文案。",
    dimensions: [
      { device: "PC 桌面端 (2K 视网膜超清·推荐)", size: "2560 × 1440 px", ratio: "16:9" },
      { device: "PC 桌面端 (全高清基准)", size: "1920 × 1080 px", ratio: "16:9" },
      { device: "移动端 (高屏占比竖屏)", size: "1080 × 1440 px", ratio: "3:4" }
    ],
    safeDistance: {
      top: "≥ 120 px",
      bottom: "≥ 80 px",
      left: "40% 留白",
      right: "≥ 80 px",
      bleed: "10% 出血",
      summary: "顶部避让导航栏 120px；左侧预留 40% 纯净背景给文字与选配按钮，车身置于右侧 60% 且车尾距右边缘 ≥ 80px。"
    },
    format: "WebP (首选无损/高质) / PNG-24 (透明底车身) / JPG",
    filesize: "建议 ≤ 800 KB (确保 LCP 秒开)",
    safetyZone: "PC 端车身主体建议居中偏右（占右侧 60% 画面）；左侧 40% 为标语文案与「立即选配」按钮留出纯色/深色安全区。顶部预留 120px 避开导航栏。",
    visualStyle: "45° 动态侧面破风姿态，高光勾勒车架线条，科技纯净光影。"
  },
  "ALSVID-G01": {
    code: "G01",
    title: "全站营销公告栏",
    role: "全站顶部促销政策速览与重要通知",
    dimensions: [
      { device: "通栏高度", size: "高度 36 ~ 44 px，宽度 100% 自适应", ratio: "横幅条" },
      { device: "可选小图标", size: "24 × 24 px (SVG / PNG)", ratio: "1:1" }
    ],
    safeDistance: {
      top: "8 px",
      bottom: "8 px",
      left: "16 px",
      right: "24 px",
      bleed: "无",
      summary: "文字上下内边距 8px，左右留出 16px~24px 安全边距，右侧预留关闭/箭头按钮空间。"
    },
    format: "纯色背景 + SVG 矢量图标",
    filesize: "图标 ≤ 20 KB",
    safetyZone: "单行文案建议 ≤ 35 个汉字，保证移动端不换行溢出。",
    visualStyle: "沉稳深绿或官方促销强调色，文字具有高对比易读性。"
  },
  "ALSVID-G02": {
    code: "G02",
    title: "全站顶部导航栏",
    role: "品牌识别、车型分类与全球语言/账户入口",
    dimensions: [
      { device: "品牌 Logo 尺寸", size: "160 × 40 px (或 200 × 50 px 高清)", ratio: "水平长标" },
      { device: "导航条高度", size: "PC 桌面端 72 ~ 80 px；移动端 60 px", ratio: "吸顶" }
    ],
    safeDistance: {
      top: "16 px",
      bottom: "16 px",
      left: "24 px",
      right: "24 px",
      bleed: "无",
      summary: "Logo 周围留出 8px 透明安全 Padding，导航整体左右边距 24px~32px。"
    },
    format: "SVG 矢量格式 (强烈推荐) 或 透明 PNG-24",
    filesize: "Logo ≤ 30 KB",
    safetyZone: "左侧 24px 留白，三功能区水平分布，移动端支持汉堡折叠。",
    visualStyle: "半透明毛玻璃底或纯白底，悬浮时不遮挡正文核心要素。"
  },
  "ALSVID-G04": {
    code: "G04",
    title: "全站公共页脚",
    role: "全站底部通用导航、政策合规与品牌版权",
    dimensions: [
      { device: "页脚 Logo", size: "140 × 36 px (SVG / 透明 PNG)", ratio: "长条" },
      { device: "认证徽章 / 支付图标", size: "统一高度 40 ~ 50 px (SVG / PNG)", ratio: "图标" }
    ],
    safeDistance: {
      top: "40 px",
      bottom: "32 px",
      left: "24 px",
      right: "24 px",
      bleed: "无",
      summary: "页脚上下留出 32px~48px 留白空间，列与列之间保持 32px 间隙。"
    },
    format: "SVG / 透明 PNG",
    filesize: "≤ 30 KB",
    safetyZone: "多列网格弹性自适应，符合欧洲 GDPR 与合规信息披露标准。",
    visualStyle: "经典深暗色系，与正文内容形成明显界限。"
  }
};

Object.assign(MODULE_SPECS, {
  'ALSVID-H02': {
    code: 'H02', title: '四款车型', role: '从已发布产品目录读取四款车型、图片与详情链接。',
    dimensions: [{ device: 'PC / mobile', size: '响应式商品卡片', ratio: '沿用商品素材' }],
    format: '已发布商品主图', filesize: '以素材库记录为准', safetyZone: '不复制或手工改写商品主档内容。',
    visualStyle: '使用现有 productGallery 前台组件。',
  },
  'ALSVID-H03': {
    code: 'H03', title: '核心技术', role: '使用已确认的核心技术与产品优势内容，不补写未经核实的参数或事实。',
    dimensions: [{ device: 'PC / mobile', size: '响应式技术优势区块', ratio: '沿用前台 features 组件' }],
    format: '经确认的 CMS 文案', filesize: '以素材库记录为准', safetyZone: '不复制或手工改写产品主档参数。',
    visualStyle: '使用现有 features 组件。',
  },
  'ALSVID-H04': {
    code: 'H04', title: '场景与品牌故事', role: '保留旧第五区块的品牌主张，不补写未经确认的故事。',
    dimensions: [{ device: 'PC / mobile', size: '响应式 CMS 内容区块', ratio: '按现有素材' }],
    format: '保留现有 CMS 内容与素材', filesize: '以素材库记录为准', safetyZone: '不增加未经审核的场景事实。',
    visualStyle: '保留旧品牌主张的现有表现形式。',
  },
});

function getInitialStorefrontOrigin() {
  if (typeof window !== 'undefined' && window.location.hostname) {
    const host = window.location.hostname;
    const proto = window.location.protocol;
    const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local') || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
    if (proto === 'http:' && isLocalHost) return `${proto}//${host}:8091`;
  }
  return '';
}

function resolveStorefrontOrigin(url) {
  try {
    const parsed = new URL(url);
    if (typeof window !== 'undefined' && window.location.hostname && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
      if (['localhost', '127.0.0.1'].includes(parsed.hostname)) {
        parsed.hostname = window.location.hostname;
      }
    }
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.origin : getInitialStorefrontOrigin();
  } catch {
    return getInitialStorefrontOrigin();
  }
}

function formatStatus(row, module) {
  if (module.kind) {
    const s = shellState(row);
    if (s.enabled === '启用' || s.enabled === '已发布') {
      return { label: `线上生效 (${s.published})`, dot: 'active' };
    }
    return { label: s.draft !== '—' ? '草稿待发' : '未开启', dot: s.draft !== '—' ? 'draft' : 'idle' };
  }
  return pageModulePublicationState(row);
}

export default function UnifiedDesignWorkspace({ active, user, onOpenEditor }) {
  const [page, setPage] = useState('home');
  const [locale, setLocale] = useState('zh');
  const [device, setDevice] = useState('desktop');
  const [selected, setSelected] = useState('ALSVID-H01');
  // G04 全站公共页脚用独立编辑器，不参与左侧其他模块的任何逻辑
  const [footerEditing, setFooterEditing] = useState(false);
  const [records, setRecords] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [origin, setOrigin] = useState(getInitialStorefrontOrigin());
  const [products, setProducts] = useState([]);
  const [slug, setSlug] = useState('');
  const [history, setHistory] = useState(null);
  const [focusResult, setFocusResult] = useState('');
  const [previewStatus, setPreviewStatus] = useState('loading');
  const [reloadSeq, setReloadSeq] = useState(0);
  const [showSpecs, setShowSpecs] = useState(true);
  const [copiedSpec, setCopiedSpec] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishNotice, setPublishNotice] = useState(null);
  const [shellReviewPage, setShellReviewPage] = useState(null);
  const [contentReviewPage, setContentReviewPage] = useState(null);

  const frame = useRef(null);
  const focusRequest = useRef({ id: 0, targets: [], replies: new Set(), found: false });
  const request = useRef(0);
  const historyRequest = useRef(0);
  const modules = modulesFor(page);
  const currentModule = modules.find(module => module.id === selected);
  const currentSpec = MODULE_SPECS[selected];

  const load = async () => {
    const seq = ++request.current;
    setLoading(true);
    setError('');
    setRecords({});
    setHistory(null);
    historyRequest.current++;
    try {
      const [rows, connection, listRows, homeRows] = await Promise.all([
        api.cmsPages({ type: 'shared_module', locale }),
        api.layoutStorefrontRevalidateStatus(),
        api.cmsPages({ type: 'product_template', locale, path: '/products' }),
        api.cmsPages({ type: 'home', locale, path: '/' })
      ]);
      const relevant = rows.filter(row => row.path.startsWith('/site-shell/'));
      const docs = await Promise.all(relevant.map(row => api.cmsPage(row.id)));
      if (seq !== request.current) return;
      setRecords(Object.fromEntries([...docs, ...listRows, ...homeRows].map(doc => [doc.path, doc])));
      const url = connection?.data?.storefrontPublicOrigin;
      setOrigin(resolveStorefrontOrigin(url));
    } catch (e) {
      if (seq === request.current) {
        setError(e.message || '读取数据失败');
      }
    } finally {
      if (seq === request.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (active && user?.role === 'admin') void load();
    return () => {
      request.current++;
      historyRequest.current++;
    };
  }, [active, locale, user?.role]);

  useEffect(() => {
    if (page !== 'detail') return;
    let alive = true;
    setProducts([]);
    (async () => {
      try {
        const list = [];
        let p = 1, result;
        do {
          result = await api.catalogProducts(locale, p++);
          list.push(...(result.items || []));
        } while (result.hasMore && alive && p <= 50);
        if (alive) {
          const vehicles = list.filter(x => x.kind === 'vehicle' && x.slug);
          setProducts(vehicles);
          setSlug(old => vehicles.some(v => v.slug === old) ? old : (vehicles[0]?.slug || ''));
        }
      } catch (e) {
        if (alive) setError(e.message || '读取车型失败');
      }
    })();
    return () => { alive = false; };
  }, [page, locale]);

  const route = page === 'home' ? '/' : page === 'list' ? '/e-bikes' : page === 'transaction' ? '/cart' : slug ? '/e-bikes/' + encodeURIComponent(slug) : '';
  const preview = origin && route ? `${origin}/${locale}${route === '/' ? '' : route}` : '';

  useEffect(() => {
    setPreviewStatus(preview ? 'loading' : 'unavailable');
    setFocusResult('');
    if (!preview) return;
    const timer = setTimeout(() => setPreviewStatus(current => current === 'ready' ? 'ready' : 'unresponsive'), 12000);
    return () => clearTimeout(timer);
  }, [preview, reloadSeq]);

  const focus = id => {
    setFocusResult('');
    if (preview && frame.current?.contentWindow) {
      const targets = homepageFocusAliases(id);
      const requestId = focusRequest.current.id + 1;
      focusRequest.current = { id: requestId, targets, replies: new Set(), found: false };
      targets.forEach(targetId => {
        frame.current.contentWindow.postMessage({ type: 'alsvid:design-focus', id: targetId, requestId }, origin);
      });
    }
  };

  useEffect(() => {
    const handler = event => {
      if (event.source !== frame.current?.contentWindow || event.origin !== origin || event.data?.type !== 'alsvid:design-focus-result') return;
      const current = focusRequest.current;
      if (event.data.requestId !== current.id || !current.targets.includes(event.data.id)) return;
      setPreviewStatus('ready');
      if (event.data.found) {
        current.found = true;
        setFocusResult('已定位当前模块');
        return;
      }
      current.replies.add(event.data.id);
      if (!current.found && current.targets.every(targetId => current.replies.has(targetId))) {
        setFocusResult('前台已连接，当前页面未找到此模块（可能隐藏或尚未接入）');
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [origin, selected]);

  useEffect(() => { focus(selected); }, [selected, preview, reloadSeq]);

  const showHistory = async module => {
    const row = records[module.path];
    if (!row) return;
    const seq = ++historyRequest.current;
    setHistory({ name: module.name, loading: true, rows: [] });
    try {
      const rows = await api.cmsVersions(row.id);
      if (seq === historyRequest.current) setHistory({ name: module.name, pageId: row.id, publishedVersion: row.publishedVersion, rows });
    } catch (e) {
      if (seq === historyRequest.current) setHistory({ name: module.name, error: e.message, rows: [] });
    }
  };

  const openModuleEditor = (moduleId) => {
    setSelected(moduleId);
    focus(moduleId);
    onOpenEditor?.(moduleId, locale, page === 'detail' ? slug : undefined);
  };

  // 只给 G04 全站公共页脚单独接一个编辑器入口；其余模块（G01/G02/页面模块）行为保持 19:57 版不变。
  
  // 在编辑旁边提供直接发布功能：公共模块打开发布审查，页面模块直接发布草稿生效
  const handlePublishModule = async (module, row) => {
    if (!module) return;
    if (module.editor) {
      editModule(module);
      return;
    }
    const targetRow = row || (module.path ? records[module.path] : null);
    if (!targetRow) {
      alert("【" + module.name + "】目前未读取到独立草稿，当前前台已是默认生效版本。");
      return;
    }

    if (module.kind) {
      setShellReviewPage(targetRow);
      return;
    }

    if (targetRow.pageType !== 'home' && targetRow.pageType !== 'custom') {
      setError('此页面类型请从对应商品或全局模块工作台启动六项发布审核。');
      return;
    }
    setContentReviewPage(targetRow);
  };

  const editModule = (module) => {
    if (!module) return;
    if (module.id === 'ALSVID-G04') { setSelected(module.id); setFooterEditing(true); return; }
    openModuleEditor(module.id);
  };

  if (user?.role !== 'admin') return <p className="hint">仅管理员可管理装修。</p>;

  return (
    <div className="udw">
      {/* 顶部主控栏：页面切换、模块编辑、语言与设备 */}
      <header className="udw-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <nav className="udw-tabs" aria-label="页面">
            {pages.map(([key, label]) => (
              <button
                key={key}
                className={'btn small' + (page === key ? ' primary' : '')}
                onClick={() => {
                  setPage(key);
                  setSelected(key === 'home' ? 'ALSVID-H01' : 'ALSVID-G01');
                  setHistory(null);
                  historyRequest.current++;
                }}
              >
                {label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            className="btn small primary"
            style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}
            onClick={() => editModule(modules.find(m => m.id === selected))}
            title="公共模块打开内容表单；页面模块在新标签页打开图形化编辑器"
          >
            <span>编辑当前模块</span>
          </button>
          <button
            type="button"
            className="btn small"
            style={{ fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 6 }}
            disabled={loading || publishing || (!currentModule?.kind && !currentModule?.editor)}
            onClick={() => {
              const currentRow = currentModule?.path ? records[currentModule.path] : null;
              handlePublishModule(currentModule, currentRow);
            }}
            title={currentModule?.kind ? '对公共模块进行六项发布审核' : '进入当前模块编辑器进行六项发布审核'}
          >
            <span>{publishing ? "正在发布…" : currentModule?.kind ? "发布当前模块" : "进入模块编辑"}</span>
          </button>
        </div>

        <div className="udw-top__side">
          <div className="udw-tabs" aria-label="语言与设备">
            {DESIGN_LOCALES.map(([key, label]) => (
              <button key={key} className={'btn small' + (locale === key ? ' primary' : '')} onClick={() => setLocale(key)}>{label}</button>
            ))}
            {DESIGN_DEVICES.map(([key, label]) => (
              <button key={key} className={'btn small' + (device === key ? ' primary' : '')} onClick={() => setDevice(key)}>{label}</button>
            ))}
          </div>
          {page === 'detail' && (
            <select aria-label="预览车型" value={slug} onChange={e => setSlug(e.target.value)}>
              <option value="">选择已发布车型</option>
              {products.map(p => <option key={p.slug} value={p.slug}>{p.title || p.slug}</option>)}
            </select>
          )}
          <button
            type="button"
            className={"btn small" + (showSpecs ? " primary" : "")}
            onClick={() => setShowSpecs(v => !v)}
            title="切换右侧设计尺寸与KV规格面板"
          >
            设计尺寸规范 {showSpecs ? "▾" : "▸"}
          </button>
          <button className="btn small" disabled={loading} onClick={load}>刷新数据</button>
        </div>
      </header>

      {error && <p className="error-text" role="alert">{error}</p>}
      {publishNotice && (
        <div className="udw-publish-banner">
          <CmsPublicationNotice publication={publishNotice} onRefresh={() => setReloadSeq(value => value + 1)}/>
          <button type="button" className="btn small" onClick={() => setPublishNotice(null)}>关闭</button>
        </div>
      )}

      {/* 工作台主体（左侧树状模块 + 右侧前台全景预览，0 弹窗！） */}
      <div className={"udw-body" + (showSpecs ? " has-specs" : "")}>
        
        {/* 左栏：高质感树状模块目录 */}
        <aside className="udw-directory">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>模块目录</h3>
            <small style={{ color: '#688070', fontSize: 11 }}>点击定位 · 新网页编辑</small>
          </div>

          <div className="udw-tree-nav">
            {modules.map(module => {
              const row = module.path ? records[module.path] : null;
              const isChild = module.id.startsWith('ALSVID-H0');
              const isSelected = selected === module.id;
              const icon = MODULE_ICONS[module.id] || '📄';
              const status = formatStatus(row, module);
              const canEdit = module.kind || module.editor;

              return (
                <div
                  key={module.id}
                  className={`udw-tree-item ${isSelected ? 'selected' : ''} ${isChild ? 'is-child' : ''}`}
                  onClick={() => {
                    if (isSelected) focus(module.id);
                    setSelected(module.id);
                    setHistory(null);
                    historyRequest.current++;
                  }}
                  onDoubleClick={() => canEdit && editModule(module)}
                >
                  <div className="udw-tree-header">
                    <span className="udw-tree-title">
                      <span className="udw-tree-icon">{icon}</span>
                      <span>{module.name}</span>
                    </span>
                    <span className="udw-tree-id">{module.id.replace('ALSVID-', '')}</span>
                  </div>

                  <div className="udw-tree-meta">
                    <span className="udw-tree-status">
                      <span className={`udw-status-dot ${status.dot}`} />
                      <span>{status.label}</span>
                    </span>

                    {canEdit ? (
                      <div className="udw-tree-actions" onClick={e => e.stopPropagation()}>
                        <button
                          type="button"
                          className="udw-action-btn primary"
                          onClick={() => editModule(module)}
                          title={module.kind ? '编辑该公共模块的内容' : '进入该模块的二级编辑器'}
                        >
                          编辑
                        </button>
                        {module.editor !== 'product-listing' && (
                          <button
                            type="button"
                            className="udw-action-btn"
                            disabled={!row || loading}
                            onClick={() => void showHistory(module)}
                            title="查看历史版本"
                          >
                            历史
                          </button>
                        )}
                      </div>
                    ) : (
                      <span style={{ fontSize: 10, color: '#888' }}>
                        {module.scope === 'structural' ? '主结构容器' : '系统保留'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {history && (
            <section className="udw-history" style={{ marginTop: 14 }}>
              <h4>{history.name} · 历史版本</h4>
              {history.loading ? <p>读取中…</p> : history.error ? <p role="alert">{history.error}</p> : <CmsVersionHistory key={history.pageId} pageId={history.pageId} versions={history.rows} publishedVersion={history.publishedVersion}/>}
              <button className="btn small" onClick={() => { historyRequest.current++; setHistory(null); }}>关闭</button>
            </section>
          )}
        </aside>

        {/* 中栏：设计尺寸与KV规格规范面板 */}
        {showSpecs && (
          <aside className="udw-specs-panel">
            <div className="udw-specs-header">
              <h3>
                <span>📐 设计尺寸与KV规范</span>
              </h3>
              <button
                type="button"
                className="udw-action-btn"
                disabled={!currentSpec}
                onClick={() => {
                  const spec = currentSpec;
                  const text = spec.title + " 设计规范：\n" +
                    spec.dimensions.map(d => "- " + d.device + ": " + d.size + " (" + d.ratio + ")").join("\n") +
                    "\n- 推荐格式: " + spec.format +
                    "\n- 体积限制: " + spec.filesize +
                    "\n- 安全视区: " + spec.safetyZone +
                    "\n- 视觉风格: " + spec.visualStyle;
                  navigator.clipboard.writeText(text);
                  setCopiedSpec(true);
                  setTimeout(() => setCopiedSpec(false), 2000);
                }}
                title="一键复制当前模块的设计尺寸要求给设计团队"
              >
                {copiedSpec ? "已复制规范" : "复制当前规范"}
              </button>
            </div>

            {/* 当前选中模块的精准规格卡片 */}
            {currentSpec ? (
                <div className="udw-specs-card is-active">
                  <div className="udw-specs-title-row">
                    <strong style={{ fontSize: 13, color: "#163624" }}>{currentSpec.title}</strong>
                    <span className="udw-specs-badge">{currentSpec.code}</span>
                  </div>
                  <div className="udw-specs-role">{currentSpec.role}</div>

                  <div className="udw-specs-dim-list">
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#385244", marginBottom: 2 }}>建议尺寸与宽高比：</div>
                    {currentSpec.dimensions.map((dim, i) => (
                      <div key={i} className="udw-specs-dim-item">
                        <span className="udw-specs-dim-device">{dim.device}</span>
                        <span className="udw-specs-dim-val">{dim.size} <small style={{ fontWeight: "normal", color: "#688070" }}>({dim.ratio})</small></span>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: "grid", gap: 4, marginTop: 4 }}>
                    <div className="udw-specs-meta-row">
                      <span className="udw-specs-meta-label">推荐格式</span>
                      <span>{currentSpec.format}</span>
                    </div>
                    <div className="udw-specs-meta-row">
                      <span className="udw-specs-meta-label">文件体积</span>
                      <span>{currentSpec.filesize}</span>
                    </div>
                  </div>

                  <div className="udw-safe-box">
                    <div className="udw-safe-header">
                      <span>📐 图像安全距离与留白规范</span>
                      <span style={{ fontSize: 10, color: "#2e6141", fontWeight: "normal" }}>严禁主体贴边/压字</span>
                    </div>
                    {currentSpec.safeDistance && (
                      <>
                        <div className="udw-safe-grid">
                          <div className="udw-safe-item">
                            <span className="udw-safe-label">顶部避让</span>
                            <span className="udw-safe-val">{currentSpec.safeDistance.top}</span>
                          </div>
                          <div className="udw-safe-item">
                            <span className="udw-safe-label">底部留白</span>
                            <span className="udw-safe-val">{currentSpec.safeDistance.bottom}</span>
                          </div>
                          <div className="udw-safe-item">
                            <span className="udw-safe-label">左侧文案</span>
                            <span className="udw-safe-val">{currentSpec.safeDistance.left}</span>
                          </div>
                          <div className="udw-safe-item">
                            <span className="udw-safe-label">右侧呼吸</span>
                            <span className="udw-safe-val">{currentSpec.safeDistance.right}</span>
                          </div>
                        </div>
                        <div className="udw-safe-note">
                          <strong>安全距离要求：</strong>{currentSpec.safeDistance.summary}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="udw-specs-tip">
                    <strong>安全视区要求：</strong>
                    <div>{currentSpec.safetyZone}</div>
                  </div>

                  <div style={{ fontSize: 11, color: "#4b6155", background: "#ffffff", padding: "6px 8px", borderRadius: 4, border: "1px solid #e1e9e4" }}>
                    <strong style={{ color: "#274435" }}>视觉与构图建议：</strong>
                    <div>{currentSpec.visualStyle}</div>
                  </div>
                </div>
            ) : <p className="hint">此模块暂无独立设计规范。</p>}
          </aside>
        )}

        {/* 右栏：正式前台真实预览 */}
        <section className="udw-preview">
          <div className="udw-top">
            <strong>正式前台预览</strong>
            <small>{focusResult || '点击左侧模块平滑定位；点击「编辑」在新标签页图形化装修'}</small>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button className="btn small" onClick={() => setReloadSeq(s => s + 1)} title="刷新前台预览">↻ 刷新预览</button>
              {preview && <a href={preview} target="_blank" rel="noreferrer">独立打开</a>}
            </div>
          </div>
          {!preview ? (
            <p className="hint">{origin ? '请选择已发布车型' : '未获取到前台访问地址，请检查连接配置。'}</p>
          ) : (
            <>
              {previewStatus === 'loading' && <p className="hint" role="status">正在连接真实前台（{origin}）…</p>}
              {previewStatus === 'unresponsive' && (
                <p className="error-text" role="alert">预览页面未返回模块定位确认。请检查前台是否启动及端口配置。</p>
              )}
              <div className={'udw-viewport ' + device}>
                <iframe
                  key={preview + ':' + reloadSeq}
                  ref={frame}
                  title="正式前台预览"
                  src={preview}
                  onLoad={() => {
                    focus(selected);
                  }}
                />
              </div>
            </>
          )}
        </section>

      </div>

      {/* G04 独立编辑器：覆盖在工作台之上，保存后回到工作台并刷新模块状态 */}
      {shellReviewPage && (
        <ShellReleaseReview
          key={shellReviewPage.id + ":" + shellReviewPage.revision}
          page={shellReviewPage}
          onClose={() => setShellReviewPage(null)}
          onPublished={async (updated) => {
            setShellReviewPage(null);
            setPublishNotice({ message: '公共模块已发布。', cache: updated?.storefrontRevalidate });
            await load();
            setReloadSeq(s => s + 1);
          }}
        />
      )}
      {contentReviewPage && <CmsHomeReleaseReview key={`${contentReviewPage.id}:${contentReviewPage.revision}`} page={contentReviewPage} onClose={() => setContentReviewPage(null)} onPublished={async updated => { setContentReviewPage(null); setPublishNotice({ message: '六项审核通过，页面已发布。', cache: updated.storefrontRevalidate }); await load(); setReloadSeq(value => value + 1); }}/>}

      {footerEditing && (
        <FooterModuleEditor
          locale={locale}
          onClose={() => { setFooterEditing(false); void load(); }}
        />
      )}
    </div>
  );
}
