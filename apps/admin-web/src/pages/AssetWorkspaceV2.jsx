import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { productFullName, productShortName, sanitizeFolderSegment } from '../product-name.js';
import './asset-workspace-v2.css';

const CATEGORY_OPTIONS = [
  { value: 'product', label: '研发 / 产品资产' },
  { value: 'page', label: '官网 / 品牌资产' },
  { value: 'marketing', label: '市场 / 营销素材' },
  { value: 'other', label: '其他 / 证书资料' },
];
const CATEGORY_LABELS = Object.fromEntries(CATEGORY_OPTIONS.map(o => [o.value, o.label]));

const USAGE_OPTIONS = [
  { key: 'hero', label: '主图' },
  { key: 'detail', label: '详情页' },
  { key: 'scene', label: '场景图' },
  { key: 'transparent', label: '透明底图' },
  { key: 'technical', label: '技术图' },
  { key: 'part', label: '零部件' },
  { key: 'package', label: '包装' },
  { key: 'manual', label: '说明书' },
  { key: 'other', label: '其他' },
];
const USAGE_LABELS = Object.fromEntries(USAGE_OPTIONS.map(o => [o.key, o.label]));

const STATUS_OPTIONS = [
  { value: 'published', label: '已发布' },
  { value: 'draft', label: '草稿 / 待审核' },
  { value: 'archived', label: '已归档' },
];
const STATUS_LABELS = Object.fromEntries(STATUS_OPTIONS.map(o => [o.value, o.label]));

const VISIBILITY_OPTIONS = [
  { value: 'public', label: '官网公开 (public)' },
  { value: 'internal', label: '私有 / 内部 (internal)' },
];

const MARKET_OPTIONS = [
  { value: '', label: '市场: 全部市场' },
  { value: 'GLOBAL', label: '市场: 全球 (GLOBAL)' },
  { value: 'EU', label: '市场: 欧洲 (EU)' },
  { value: 'DE', label: '市场: 德国 (DE)' },
  { value: 'US', label: '市场: 美国 (US)' },
  { value: 'CN', label: '市场: 中国 (CN)' },
];

const LINK_ROLES = [
  { value: 'hero', label: '主图 (hero)' },
  { value: 'gallery', label: '画廊轮播 (gallery)' },
  { value: 'detail', label: '详情图文 (detail)' },
  { value: 'kv', label: '主视觉 KV (kv)' },
  { value: 'banner', label: '横幅海报 (banner)' },
  { value: 'package', label: '包装配件 (package)' },
  { value: 'certificate', label: '合规证书 (certificate)' },
  { value: 'drawing', label: '工程图纸 (drawing)' },
];

const CHANNELS = [
  { value: 'storefront', label: '官网商城 (storefront)' },
  { value: 'product', label: '产品研发 (product)' },
];

// 对齐原版 V2.0 的 7 个主用途标签，避免折行拥挤
const USAGE_TABS = [
  { key: 'all', label: '全部用途' },
  { key: 'hero', label: '主图' },
  { key: 'detail', label: '详情页' },
  { key: 'scene', label: '场景图' },
  { key: 'transparent', label: '透明底图' },
  { key: 'video', label: '视频', kind: 'video' },
  { key: 'other_doc', label: '文档', kind: 'other' },
];

// 引用位置：素材被「谁」取用。链路是 整车产品信息 → 素材库 → 首页/商品详情页，
// 所以这里筛的是取用方，不是素材的出身（出身看左侧车型树）。
const REF_VIEWS = [
  { key: '', label: '全部' },
  { key: 'home', label: '首页' },
  { key: 'detail', label: '商品详情页' },
  { key: 'none', label: '未被引用' },
];

const SOURCE_VIEWS = [
  { key: 'all', label: '全部来源' },
  { key: 'original', label: '原始素材' },
  { key: 'storefront', label: '商城素材' },
  { key: 'marketing', label: '营销素材' },
  { key: 'ai', label: 'AI 生成' },
];

const REWORK_DEFECT_TAGS = ['阴影残留', 'Logo未去净', '比例变形', '画质压缩', '背景杂物', '配色失真'];
const AI_TAG = 'AI生成';
const REWORK_TAG = '需回炉';

/* ── 线性矢量图标（1:1 匹配 V2.0 原版设计） ── */
const IconSidebar = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="2.5" width="12" height="11" rx="2" />
    <line x1="6" y1="2.5" x2="6" y2="13.5" />
  </svg>
);
const IconCheckBatch = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3.2 8.5 6.4 11.6 12.8 4.8" />
  </svg>
);
const IconUploadCloud = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5.2 12H4a2.6 2.6 0 0 1-.4-5.16A3.6 3.6 0 0 1 10.6 5.6 2.7 2.7 0 0 1 12 12h-1.2" />
    <path d="M8 13.5V7.5" />
    <polyline points="5.8 9.6 8 7.4 10.2 9.6" />
  </svg>
);
const IconSparkle = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#d99a18" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
  </svg>
);
const IconFolder = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 4.2A1.2 1.2 0 0 1 3.2 3h3l1.3 1.5h5.3A1.2 1.2 0 0 1 14 5.7v6.1A1.2 1.2 0 0 1 12.8 13H3.2A1.2 1.2 0 0 1 2 11.8Z" />
  </svg>
);
const IconBike = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="4" cy="11.2" r="2.3" />
    <circle cx="12" cy="11.2" r="2.3" />
    <path d="M4 11.2 6.8 6.5h3.2l2 4.7M6.8 6.5l1.5 4.7M9.6 4.8h1.8" />
  </svg>
);
const IconCube = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 2 13.4 5v6L8 14 2.6 11V5z" />
    <path d="M8 8 2.6 5M8 8l5.4-3M8 8v6" />
  </svg>
);
const IconStar = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="8 2.2 9.8 6 14 6.5 10.9 9.4 11.7 13.6 8 11.6 4.3 13.6 5.1 9.4 2 6.5 6.2 6" />
  </svg>
);
const IconDoc = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 2.2h5.2L12.5 5.5v8.3H4z" />
    <polyline points="9.2 2.2 9.2 5.5 12.5 5.5" />
    <line x1="6" y1="8.4" x2="10.5" y2="8.4" />
    <line x1="6" y1="10.8" x2="9.2" y2="10.8" />
  </svg>
);
const IconSearch = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <circle cx="7" cy="7" r="4.6" />
    <line x1="10.6" y1="10.6" x2="14" y2="14" />
  </svg>
);
const IconGrid = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
    <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="0.8" />
    <rect x="9" y="2.5" width="4.5" height="4.5" rx="0.8" />
    <rect x="2.5" y="9" width="4.5" height="4.5" rx="0.8" />
    <rect x="9" y="9" width="4.5" height="4.5" rx="0.8" />
  </svg>
);
const IconList = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <line x1="3" y1="4.5" x2="13" y2="4.5" />
    <line x1="3" y1="8" x2="13" y2="8" />
    <line x1="3" y1="11.5" x2="13" y2="11.5" />
  </svg>
);
const IconLock = () => (
  <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
    <rect x="3.5" y="7" width="9" height="6.8" rx="1.4" />
    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
  </svg>
);
const IconBolt = () => (
  <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="8.8 1.8 3.6 9 8 9 7.2 14.2 12.4 7 8 7" />
  </svg>
);
const IconChevronRight = () => (
  <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 3.5 10.5 8 6 12.5" />
  </svg>
);

function formatBytes(bytes) {
  const value = Number(bytes || 0);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(2)} MB`;
  return `${(value / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('zh-CN', { hour12: false });
}

function splitCsv(text) {
  return String(text || '').split(/[,，\n]/).map(s => s.trim()).filter(Boolean);
}

function formatFormatBadge(asset) {
  const mime = String(asset.contentType || '').toLowerCase();
  if (mime.includes('png')) return 'PNG';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'JPG';
  if (mime.includes('webp')) return 'WEBP';
  if (mime.includes('avif')) return 'AVIF';
  if (mime.includes('svg')) return 'SVG';
  if (mime.includes('mp4')) return 'MP4';
  if (mime.includes('webm')) return 'WEBM';
  if (mime.includes('pdf')) return 'PDF';
  const ext = String(asset.fileName || '').split('.').pop();
  return ext ? ext.slice(0, 6).toUpperCase() : String(asset.kind || 'FILE').toUpperCase();
}

function isTransparentAsset(asset) {
  const folder = String(asset?.folder || '');
  const label = String(asset?.label || asset?.fileName || '');
  return asset?.usage === 'transparent' || folder.includes('透明') || label.includes('透明底');
}

function isReworkAsset(asset) {
  return Array.isArray(asset?.tags) && asset.tags.some(t => t === REWORK_TAG || t === 'rework');
}

function deriveVehicleFolderRoot(product) {
  const folderRoot = sanitizeFolderSegment(product?.folderRoot || '');
  if (folderRoot) return folderRoot;
  return productShortName(product) || sanitizeFolderSegment(product?.id || '未命名车型');
}

function shortProductTitle(product) {
  return deriveVehicleFolderRoot(product);
}

function shortProductSubtitle(product) {
  const title = shortProductTitle(product);
  const rawName = productFullName(product);
  if (rawName && rawName !== title) return rawName;
  return '整车产品';
}

function shortCardTag(asset) {
  const prod = asset?.linkedProducts?.[0];
  if (prod) {
    const label = shortProductTitle(prod);
    if (asset?.folder && (asset.folder === label || asset.folder.startsWith(`${label}/`))) return asset.folder;
    return asset?.folder ? `${label} · ${asset.folder}` : label;
  }
  return asset?.folder || CATEGORY_LABELS[asset?.category] || '未归档';
}

function computeAutoFolder({ productFolderRoot = '', category, usage, shared, originalMode }) {
  const usageLabel = USAGE_LABELS[usage] || '';
  if (shared) return usageLabel ? `通用素材/${usageLabel}` : '通用素材';
  const vehicleRoot = sanitizeFolderSegment(productFolderRoot);
  if (category === 'product') {
    if (vehicleRoot) return usageLabel ? `${vehicleRoot}/${usageLabel}` : vehicleRoot;
    return usageLabel ? `原始素材/${usageLabel}` : '原始素材';
  }
  if (originalMode) return usageLabel ? `原始素材/${usageLabel}` : '原始素材';
  if (category === 'page') return usageLabel ? `品牌资产/${usageLabel}` : '品牌资产';
  if (category === 'marketing') return usageLabel ? `营销推广/${usageLabel}` : '营销推广';
  if (category === 'other') return usageLabel ? `资质证书/${usageLabel}` : '资质证书';
  return usageLabel || '';
}

function AssetThumbnail({ asset, className = 'aw2-card__img', cover = false }) {
  const [fallback, setFallback] = useState(false);
  useEffect(() => { setFallback(false); }, [asset?.id, asset?.checksum]);

  if (!asset) return null;
  if (asset.kind === 'image') {
    const src = fallback ? api.assetUrl(asset.id) : api.assetThumbnailUrl(asset.id, asset.checksum);
    return (
      <img
        className={`${className}${cover ? ' aw2-card__img--cover' : ''}`}
        src={src}
        alt={asset.label || asset.fileName || '素材预览'}
        loading="lazy"
        decoding="async"
        onError={() => { if (!fallback) setFallback(true); }}
      />
    );
  }
  if (asset.kind === 'video') {
    return (
      <div className="aw2-kind-preview aw2-kind-preview--video">
        <video src={api.assetUrl(asset.id)} muted playsInline preload="metadata" />
        <span className="aw2-kind-preview__tag">VIDEO</span>
      </div>
    );
  }
  return (
    <div className="aw2-kind-preview aw2-kind-preview--doc">
      <span className="aw2-kind-preview__ext">{formatFormatBadge(asset)}</span>
      <span className="aw2-kind-preview__name">{asset.fileName || asset.label || '文档文件'}</span>
    </div>
  );
}

export default function AssetWorkspaceV2({
  active = true,
  user = null,
  embedded = false,
  standalone = false,
  initialView = 'all',
  fixedProductId = '',
  fixedProductName = '',
  title = '',
  subtitle = '',
  onNotify = null,
}) {
  const canEdit = !user || user.role === 'admin';

  const [treeCollapsed, setTreeCollapsed] = useState(false);
  const [expandedVehicles, setExpandedVehicles] = useState({});
  const [syncingFolders, setSyncingFolders] = useState(false);
  const [activeTree, setActiveTree] = useState(fixedProductId ? `product:${fixedProductId}` : 'all');
  const [activeUsage, setActiveUsage] = useState('all');
  const [sourceView, setSourceView] = useState(initialView || 'all');
  const [refView, setRefView] = useState('');
  const [marketFilter, setMarketFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [viewMode, setViewMode] = useState('grid');
  const [batchMode, setBatchMode] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 24;

  const [assets, setAssets] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState('');
  const [productIndex, setProductIndex] = useState(null);
  const [allProducts, setAllProducts] = useState([]);
  const [dbFolders, setDbFolders] = useState([]);
  const [storageHealth, setStorageHealth] = useState({ checked: false, ok: false, r2Configured: null, note: '检测中' });

  const [selectedIds, setSelectedIds] = useState([]);
  const [drawerId, setDrawerId] = useState('');
  const [drawerDetail, setDrawerDetail] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerTab, setDrawerTab] = useState('info');
  const [drawerCheckerboard, setDrawerCheckerboard] = useState(false);
  const [drawerBusy, setDrawerBusy] = useState(false);
  const [drawerMessage, setDrawerMessage] = useState({ text: '', error: false });

  const [editForm, setEditForm] = useState({
    label: '', category: 'product', usage: '', folder: '', shared: false,
    visibility: 'public', status: 'published', tagsText: '', langsText: '', marketsText: '',
  });
  const [replaceNote, setReplaceNote] = useState('');
  const replaceFileInputRef = useRef(null);

  const [linkForm, setLinkForm] = useState({
    targetType: 'product', productId: fixedProductId || '', skuCode: '',
    role: 'gallery', channel: 'storefront', sortOrder: 0,
  });
  const [linkSkuOptions, setLinkSkuOptions] = useState([]);

  const [reworkAsset, setReworkAsset] = useState(null);
  const [reworkDefects, setReworkDefects] = useState([]);
  const [reworkNote, setReworkNote] = useState('');
  const [reworkBusy, setReworkBusy] = useState(false);
  const reworkReplaceRef = useRef(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadDragging, setUploadDragging] = useState(false);
  const [uploadFiles, setUploadFiles] = useState([]);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadResults, setUploadResults] = useState([]);
  const [uploadForm, setUploadForm] = useState(() => {
    const initCat = initialView === 'marketing' ? 'marketing' : initialView === 'storefront' ? 'page' : 'product';
    const initOrig = initialView === 'original';
    return {
      category: initCat, usage: initOrig ? 'transparent' : 'detail', shared: false, originalMode: initOrig,
      folder: computeAutoFolder({ category: initCat, usage: initOrig ? 'transparent' : 'detail', shared: false, originalMode: initOrig }),
      folderManual: false, productId: fixedProductId || '', linkRole: initOrig ? 'gallery' : 'detail',
      linkChannel: initOrig ? 'product' : 'storefront', labelPrefix: '', tagsText: '', langsText: 'zh,en',
      marketsText: 'GLOBAL', visibility: 'public', status: 'published', isAiGenerated: false,
    };
  });

  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchMessage, setBatchMessage] = useState('');
  const [batchForm, setBatchForm] = useState({
    applyCategory: false, category: 'page', applyFolder: false, usage: 'detail', shared: false, originalMode: false,
    folder: '品牌资产/详情页', applyVisibility: false, visibility: 'public', applyStatus: false, status: 'published',
    applyProductLink: false, productId: fixedProductId || '', linkRole: 'detail', linkChannel: 'storefront',
  });

  const [notice, setNotice] = useState({ text: '', error: false });
  const pushNotice = useCallback((text, error = false) => {
    setNotice({ text: String(text || ''), error });
    if (onNotify && text) onNotify(text, error);
  }, [onNotify]);

  useEffect(() => {
    if (fixedProductId) {
      setActiveTree(`product:${fixedProductId}`);
      setPage(1);
    }
  }, [fixedProductId]);

  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedQuery(searchQuery.trim()); setPage(1); }, 240);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const activeScope = useMemo(() => {
    if (fixedProductId) return { type: 'product', productId: fixedProductId, folder: '', usageKey: '' };
    if (activeTree.startsWith('vfolder:')) {
      const rest = activeTree.slice(8);
      const [pid = '', ukey = '', ...fpath] = rest.split('::');
      return { type: 'vehicleFolder', productId: pid, usageKey: ukey, folder: fpath.join('::') };
    }
    if (activeTree.startsWith('product:')) return { type: 'product', productId: activeTree.slice(8), folder: '', usageKey: '' };
    if (activeTree.startsWith('folder:')) return { type: 'folder', productId: '', folder: activeTree.slice(7), usageKey: '' };
    if (activeTree === 'unfiled') return { type: 'unfiled', productId: '', folder: '', usageKey: '' };
    if (activeTree === 'shared') return { type: 'shared', productId: '', folder: '', usageKey: '' };
    if (activeTree === 'review') return { type: 'review', productId: '', folder: '', usageKey: '' };
    if (activeTree === 'brand') return { type: 'brand', productId: '', folder: '', usageKey: '' };
    if (activeTree === 'cert') return { type: 'cert', productId: '', folder: '', usageKey: '' };
    return { type: 'all', productId: '', folder: '', usageKey: '' };
  }, [activeTree, fixedProductId]);

  const loadStorageHealth = useCallback(async () => {
    try {
      const [healthRes, conn] = await Promise.all([
        fetch('/api/health', { cache: 'no-store' }).then(async r => ({ status: r.status, body: await r.json().catch(() => null) })).catch(() => null),
        api.systemConnections().catch(() => null),
      ]);
      const r2Conn = conn?.r2 || conn?.objectStorage || conn?.services?.r2 || null;
      const configuredFromHealth = healthRes?.body?.objectStorageConfigured;
      const configuredFromConn = r2Conn ? Boolean(r2Conn.configured ?? r2Conn.connected ?? r2Conn.ok) : null;
      const r2Ok = configuredFromHealth ?? configuredFromConn;
      const dbOk = healthRes?.body?.database === 'connected';
      setStorageHealth({
        checked: true,
        ok: healthRes?.status === 200 && dbOk && Boolean(r2Ok),
        r2Configured: r2Ok,
        note: healthRes?.status === 200 && dbOk && r2Ok ? 'Cloudflare R2 已连接' : (healthRes?.body?.error || 'PostgreSQL 实时'),
      });
    } catch {
      setStorageHealth({ checked: true, ok: false, r2Configured: null, note: '健康检查不可用' });
    }
  }, []);

  const loadMetadata = useCallback(async () => {
    try {
      const [idx, prods, folderRes] = await Promise.all([
        api.assetProductIndex().catch(() => null),
        api.products(undefined, { lite: true }).catch(() => []),
        api.assetFolders({}).catch(() => ({ items: [] })),
      ]);
      if (idx) setProductIndex(idx);
      setAllProducts(Array.isArray(prods) ? prods : []);
      setDbFolders(Array.isArray(folderRes?.items) ? folderRes.items : []);
    } catch {}
  }, []);

  const loadAssets = useCallback(async () => {
    if (!active) return;
    setLoading(true);
    setListError('');
    try {
      const usageMeta = USAGE_TABS.find(t => t.key === activeUsage);
      const isReworkFilter = statusFilter === '__rework__';
      const scopeParam = ['shared', 'brand', 'cert'].includes(activeScope.type)
        ? activeScope.type
        : activeScope.type === 'review'
          ? 'unclassified'
          : '';
      const isCustomVehicleFolder = activeScope.type === 'vehicleFolder' && activeScope.usageKey === 'custom';
      const forcedVehicleUsage = activeScope.type === 'vehicleFolder' && activeScope.usageKey && activeScope.usageKey !== 'custom'
        ? activeScope.usageKey
        : '';
      const query = {
        page,
        pageSize,
        assetView: sourceView === 'all' || sourceView === 'ai' ? '' : sourceView,
        ref: refView,
        tag: sourceView === 'ai' ? AI_TAG : (isReworkFilter ? REWORK_TAG : ''),
        kind: forcedVehicleUsage ? '' : (usageMeta?.kind || ''),
        usage: forcedVehicleUsage || (!usageMeta?.kind && activeUsage !== 'all' ? activeUsage : ''),
        productId: activeScope.productId || '',
        scope: scopeParam,
        folder: (activeScope.type === 'folder' || isCustomVehicleFolder) ? activeScope.folder : '',
        unfiled: activeScope.type === 'unfiled' ? '1' : '',
        status: isReworkFilter ? '' : statusFilter,
        market: marketFilter,
        q: debouncedQuery,
      };
      const data = await api.assets(query);
      setAssets(Array.isArray(data?.items) ? data.items : []);
      setTotal(Number(data?.total || 0));
    } catch (error) {
      setListError(error.message || '加载素材列表失败');
      setAssets([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [active, page, pageSize, sourceView, refView, activeScope, activeUsage, statusFilter, marketFilter, debouncedQuery]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadMetadata(), loadAssets(), loadStorageHealth()]);
  }, [loadMetadata, loadAssets, loadStorageHealth]);

  useEffect(() => { if (active) { loadMetadata(); loadStorageHealth(); } }, [active, loadMetadata, loadStorageHealth]);
  useEffect(() => { if (active) loadAssets(); }, [active, loadAssets]);

  const openDrawer = useCallback(async (assetId, initialTab = 'info') => {
    setDrawerId(assetId);
    setDrawerDetail(null);
    setDrawerTab(initialTab);
    setDrawerLoading(true);
    setDrawerMessage({ text: '', error: false });
    try {
      const detail = await api.asset(assetId);
      setDrawerDetail(detail);
      setDrawerCheckerboard(isTransparentAsset(detail));
      setEditForm({
        label: detail.label || '', category: detail.category || 'product', usage: detail.usage || '',
        folder: detail.folder || '', shared: Boolean(detail.shared), visibility: detail.visibility || 'public',
        status: detail.status || 'published',
        tagsText: Array.isArray(detail.tags) ? detail.tags.join(', ') : '',
        langsText: Array.isArray(detail.langs) ? detail.langs.join(', ') : '',
        marketsText: Array.isArray(detail.markets) ? detail.markets.join(', ') : '',
      });
    } catch (error) {
      setDrawerDetail(null);
      setDrawerMessage({ text: error.message || '加载素材详情失败', error: true });
    } finally {
      setDrawerLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!drawerId || linkForm.targetType !== 'sku' || !linkForm.productId) {
      setLinkSkuOptions([]);
      return;
    }
    let alive = true;
    api.product(linkForm.productId).then(prod => {
      if (!alive) return;
      const skus = Array.isArray(prod?.skus) ? prod.skus : [];
      setLinkSkuOptions(skus);
      setLinkForm(prev => (skus[0]?.code && !skus.some(s => s.code === prev.skuCode)) ? { ...prev, skuCode: skus[0].code } : prev);
    }).catch(() => { if (alive) setLinkSkuOptions([]); });
    return () => { alive = false; };
  }, [drawerId, linkForm.targetType, linkForm.productId]);

  const productOptions = useMemo(() => {
    const map = new Map();
    for (const p of (productIndex?.products || [])) {
      const folderRoot = p.folderRoot || deriveVehicleFolderRoot(p);
      const subfolders = Array.isArray(p.subfolders) && p.subfolders.length
        ? p.subfolders
        : USAGE_OPTIONS.map(u => ({ key: u.key, label: u.label, path: `${folderRoot}/${u.label}`, total: Number(p.usages?.[u.key] || 0), isDefault: true }));
      map.set(p.id, {
        id: p.id, name: p.name || p.model || p.id, shortName: p.shortName || '', model: p.model || '', kind: p.kind || 'vehicle',
        folderRoot, total: Number(p.total || 0), usages: p.usages || {}, subfolders,
      });
    }
    for (const p of allProducts) {
      const isNormalVehicle = p.kind === 'vehicle' && !p.deletedAt && (!p.status || p.status === '启用');
      if (!map.has(p.id) && (isNormalVehicle || p.id === fixedProductId)) {
        const folderRoot = deriveVehicleFolderRoot(p);
        map.set(p.id, {
          id: p.id, name: p.name || p.model || p.id, shortName: p.shortName || '', specs: p.specs, model: p.model || '', kind: p.kind || 'vehicle',
          folderRoot, total: 0, usages: {},
          subfolders: USAGE_OPTIONS.map(u => ({ key: u.key, label: u.label, path: `${folderRoot}/${u.label}`, total: 0, isDefault: true })),
        });
      }
    }
    return [...map.values()].sort((a, b) =>
      String(a.folderRoot || a.name).localeCompare(String(b.folderRoot || b.name), 'en', { numeric: true, sensitivity: 'base' })
    );
  }, [allProducts, productIndex, fixedProductId]);

  const currentProduct = useMemo(
    () => productOptions.find(p => p.id === activeScope.productId) || null,
    [productOptions, activeScope.productId]
  );

  const resolveProductFolderRoot = useCallback((pid) => {
    if (!pid) return '';
    return productOptions.find(p => p.id === pid)?.folderRoot || '';
  }, [productOptions]);

  const usageCounts = useMemo(() => {
    if ((activeScope.type === 'product' || activeScope.type === 'vehicleFolder') && currentProduct) {
      return { all: Number(currentProduct.total || 0), ...(currentProduct.usages || {}) };
    }
    if (activeScope.type === 'all') {
      return {
        all: Number(productIndex?.total || 0),
        video: Number(productIndex?.kinds?.video || 0),
        other_doc: Number(productIndex?.kinds?.other || 0),
        ...(productIndex?.globalUsage || {}),
      };
    }
    return {};
  }, [activeScope, currentProduct, productIndex]);

  const breadcrumbText = useMemo(() => {
    if (fixedProductId) return fixedProductName || currentProduct?.folderRoot || currentProduct?.name || `车型 ${fixedProductId}`;
    if (activeScope.type === 'vehicleFolder') return activeScope.folder || `${shortProductTitle(currentProduct)} / ${USAGE_LABELS[activeScope.usageKey] || ''}`;
    if (activeScope.type === 'product') return shortProductTitle(currentProduct) || activeScope.productId;
    if (activeScope.type === 'folder') return activeScope.folder || '指定目录';
    if (activeScope.type === 'unfiled') return '未放入目录';
    if (activeScope.type === 'shared') return '通用素材';
    if (activeScope.type === 'review') return '待关联 / 待审核';
    if (activeScope.type === 'brand') return '品牌资产';
    if (activeScope.type === 'cert') return '证书资料';
    return '全部资产';
  }, [fixedProductId, fixedProductName, activeScope, currentProduct]);

  const visiblePageBytes = useMemo(() => assets.reduce((sum, item) => sum + Number(item.sizeBytes || 0), 0), [assets]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  const toggleSelect = (id, event) => {
    if (event) event.stopPropagation();
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleSelectPage = () => {
    const pageIds = assets.map(a => a.id);
    if (!pageIds.length) return;
    const allSelected = pageIds.every(id => selectedIds.includes(id));
    setSelectedIds(prev => (allSelected ? prev.filter(id => !pageIds.includes(id)) : [...new Set([...prev, ...pageIds])]));
  };

  const handleSaveEdit = async (event) => {
    event.preventDefault();
    if (!drawerDetail || drawerBusy) return;
    setDrawerBusy(true);
    setDrawerMessage({ text: '', error: false });
    try {
      const updatedAsset = await api.updateAsset(drawerDetail.id, {
        label: editForm.label.trim(),
        category: editForm.category,
        folder: editForm.folder.trim(),
        visibility: editForm.visibility,
        status: editForm.status,
        tags: splitCsv(editForm.tagsText),
        langs: splitCsv(editForm.langsText).map(s => s.toLowerCase()),
        markets: splitCsv(editForm.marketsText).map(s => s.toUpperCase()),
      });
      await Promise.all([openDrawer(drawerDetail.id, 'info'), loadAssets(), loadMetadata()]);
      const refreshNote = updatedAsset?.storefrontRevalidate && !updatedAsset.storefrontRevalidate.ok ? '；官网缓存刷新未确认，请打开官网核对' : '';
      setDrawerMessage({ text: '素材属性与分类已保存' + refreshNote, error: Boolean(refreshNote) });
      pushNotice('素材属性与分类已保存' + refreshNote, Boolean(refreshNote));
    } catch (error) {
      setDrawerMessage({ text: error.message || '保存失败', error: true });
    } finally {
      setDrawerBusy(false);
    }
  };

  const resolveDetailVehicleRoot = useCallback((detail) => {
    const productLink = (detail?.links || []).find(l => l.targetType === 'product' && resolveProductFolderRoot(l.targetId));
    return productLink ? resolveProductFolderRoot(productLink.targetId) : '';
  }, [resolveProductFolderRoot]);

  const applyEditFolderPreset = (presetType) => {
    const vehicleRoot = resolveDetailVehicleRoot(drawerDetail);
    setEditForm(prev => {
      const next = { ...prev };
      if (presetType === 'original-transparent') { next.category = 'product'; next.shared = false; next.usage = 'transparent'; next.folder = vehicleRoot ? `${vehicleRoot}/透明底图` : '原始素材/透明底图'; }
      else if (presetType === 'original-hero') { next.category = 'product'; next.shared = false; next.usage = 'hero'; next.folder = vehicleRoot ? `${vehicleRoot}/主图` : '原始素材/主图'; }
      else if (presetType === 'original-detail') { next.category = 'product'; next.shared = false; next.usage = 'detail'; next.folder = vehicleRoot ? `${vehicleRoot}/详情页` : '原始素材/详情页'; }
      else if (presetType === 'page-hero') { next.category = 'page'; next.shared = false; next.usage = 'hero'; next.folder = '品牌资产/主图'; }
      else if (presetType === 'page-detail') { next.category = 'page'; next.shared = false; next.usage = 'detail'; next.folder = '品牌资产/详情页'; }
      else if (presetType === 'page-scene') { next.category = 'page'; next.shared = false; next.usage = 'scene'; next.folder = '品牌资产/场景图'; }
      else if (presetType === 'shared') { next.shared = true; next.folder = computeAutoFolder({ category: prev.category, usage: prev.usage || 'detail', shared: true, originalMode: false }); }
      return next;
    });
  };

  const handleReplaceFile = async (event, targetAsset = null, clearRework = false) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const item = targetAsset || drawerDetail;
    if (!file || !item) return;
    if (targetAsset) setReworkBusy(true); else setDrawerBusy(true);
    try {
      const note = (targetAsset ? reworkNote.trim() : replaceNote.trim()) || '替换为修复版本';
      await api.replaceAsset(item.id, file, { note });
      if (clearRework && Array.isArray(item.tags)) {
        const cleaned = item.tags.filter(t => t !== REWORK_TAG && !REWORK_DEFECT_TAGS.includes(t));
        await api.updateAsset(item.id, { tags: cleaned, status: 'published' });
      }
      if (targetAsset) {
        setReworkAsset(null);
        await refreshAll();
        pushNotice('已上传新版本并清除回炉标记');
      } else {
        setReplaceNote('');
        await Promise.all([openDrawer(item.id, 'versions'), loadAssets(), loadMetadata()]);
        setDrawerMessage({ text: '已创建新版本并更新当前文件', error: false });
        pushNotice('已上传素材新版本');
      }
    } catch (error) {
      const refHint = error.details?.existingLabel ? `（已存在资产：${error.details.existingLabel}）` : '';
      const msg = `${error.message || '替换版本失败'}${refHint}`;
      if (targetAsset) pushNotice(msg, true); else setDrawerMessage({ text: msg, error: true });
    } finally {
      setReworkBusy(false);
      setDrawerBusy(false);
    }
  };

  const openReworkModal = (asset) => {
    const existing = Array.isArray(asset?.tags) ? asset.tags.filter(t => REWORK_DEFECT_TAGS.includes(t)) : [];
    setReworkAsset(asset);
    setReworkDefects(existing);
    setReworkNote('');
  };

  const handleSubmitRework = async (passQc = false) => {
    if (!reworkAsset || reworkBusy) return;
    setReworkBusy(true);
    try {
      const baseTags = Array.isArray(reworkAsset.tags) ? reworkAsset.tags : [];
      const cleaned = baseTags.filter(t => t !== REWORK_TAG && t !== 'rework' && !REWORK_DEFECT_TAGS.includes(t));
      const nextTags = passQc ? cleaned : [...new Set([...cleaned, REWORK_TAG, ...reworkDefects])];
      const refCount = Number(reworkAsset.linkCount || 0) + Number(reworkAsset.legacyRefCount || 0);
      const nextStatus = passQc ? 'published' : (refCount > 0 ? reworkAsset.status : 'draft');
      await api.updateAsset(reworkAsset.id, { tags: nextTags, status: nextStatus });
      setReworkAsset(null);
      await refreshAll();
      pushNotice(passQc ? '已解除回炉状态并设为已发布' : '已打回标注「需回炉」，保留原文件追溯');
    } catch (error) {
      pushNotice(error.message || '回炉操作失败', true);
    } finally {
      setReworkBusy(false);
    }
  };

  const handleAddLink = async (event) => {
    event.preventDefault();
    if (!drawerDetail || drawerBusy) return;
    const targetId = linkForm.targetType === 'sku' ? linkForm.skuCode.trim() : linkForm.productId.trim();
    if (!targetId) { setDrawerMessage({ text: '请选择要关联的车型或 SKU', error: true }); return; }
    setDrawerBusy(true);
    setDrawerMessage({ text: '', error: false });
    try {
      await api.addAssetLink(drawerDetail.id, {
        targetType: linkForm.targetType, targetId, role: linkForm.role,
        channel: linkForm.channel, sortOrder: Number(linkForm.sortOrder || 0),
      });
      await Promise.all([openDrawer(drawerDetail.id, 'links'), loadAssets(), loadMetadata()]);
      setDrawerMessage({ text: '已新增业务关联', error: false });
    } catch (error) {
      setDrawerMessage({ text: error.message || '添加关联失败', error: true });
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleRemoveLink = async (linkId) => {
    if (!drawerDetail || drawerBusy) return;
    setDrawerBusy(true);
    try {
      await api.removeAssetLink(linkId);
      await Promise.all([openDrawer(drawerDetail.id, 'links'), loadAssets(), loadMetadata()]);
      setDrawerMessage({ text: '已移除该关联', error: false });
    } catch (error) {
      setDrawerMessage({ text: error.message || '移除关联失败', error: true });
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleDeleteOne = async () => {
    if (!drawerDetail || drawerBusy) return;
    if (!window.confirm(`确认删除「${drawerDetail.label || drawerDetail.fileName || drawerDetail.id}」？若已被页面、SKU 或车型引用，系统将拒绝删除。`)) return;
    setDrawerBusy(true);
    try {
      await api.deleteAsset(drawerDetail.id);
      setDrawerId('');
      setDrawerDetail(null);
      setSelectedIds(prev => prev.filter(id => id !== drawerDetail.id));
      await refreshAll();
      pushNotice('素材已安全删除');
    } catch (error) {
      const refs = Array.isArray(error.details?.references) ? `（引用：${error.details.references.join('、')}）` : '';
      setDrawerMessage({ text: `${error.message || '删除失败'}${refs}`, error: true });
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleUploadSubmit = async (event) => {
    event.preventDefault();
    if (!uploadFiles.length || uploadBusy) return;
    setUploadBusy(true);
    setUploadResults([]);
    const results = [];
    for (const file of uploadFiles) {
      const baseName = file.name.replace(/\.[^.]+$/, '');
      const label = uploadForm.labelPrefix.trim()
        ? (uploadFiles.length > 1 ? `${uploadForm.labelPrefix.trim()} · ${baseName}` : uploadForm.labelPrefix.trim())
        : baseName;
      const tags = splitCsv(uploadForm.tagsText);
      if (uploadForm.isAiGenerated && !tags.includes(AI_TAG)) tags.push(AI_TAG);
      try {
        const targetProductId = fixedProductId || uploadForm.productId;
        const targetFolderRoot = resolveProductFolderRoot(targetProductId);
        const res = await api.uploadAsset(file, {
          category: uploadForm.category,
          usage: uploadForm.usage,
          shared: uploadForm.shared,
          productId: targetProductId,
          folder: uploadForm.folder.trim() || computeAutoFolder({ productFolderRoot: targetFolderRoot, category: uploadForm.category, usage: uploadForm.usage, shared: uploadForm.shared, originalMode: uploadForm.originalMode }),
          label, tags,
          langs: splitCsv(uploadForm.langsText).map(s => s.toLowerCase()),
          markets: splitCsv(uploadForm.marketsText).map(s => s.toUpperCase()),
          visibility: uploadForm.visibility,
          status: uploadForm.status,
        });
        let linkError = '';
        if (targetProductId && res?.asset?.id) {
          try {
            await api.addAssetLink(res.asset.id, {
              targetType: 'product', targetId: targetProductId,
              role: uploadForm.linkRole, channel: uploadForm.linkChannel,
            });
          } catch (e) { linkError = '素材已上传，但关联产品失败：' + (e.message || '未知原因') + '，请在素材详情中重新关联'; }
        }
        results.push({ fileName: file.name, ok: !linkError, reused: Boolean(res?.reused), error: linkError || undefined });
      } catch (error) {
        results.push({ fileName: file.name, ok: false, error: error.message || '上传失败' });
      }
    }
    setUploadResults(results);
    setUploadBusy(false);
    const okCount = results.filter(r => r.ok).length;
    if (okCount > 0) {
      setUploadFiles([]);
      await refreshAll();
      pushNotice(`已处理 ${okCount}/${results.length} 个文件上传`);
    }
  };

  const handleBatchZip = async () => {
    if (!selectedIds.length) return;
    try {
      const { blob, filename } = await api.assetsZip(selectedIds);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename || 'alsvid-assets.zip';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      pushNotice(`已打包下载 ${selectedIds.length} 项素材`);
    } catch (error) {
      pushNotice(error.message || '打包下载失败', true);
    }
  };

  const handleBatchDelete = async () => {
    if (!selectedIds.length || batchBusy) return;
    if (!window.confirm(`确认尝试删除已选的 ${selectedIds.length} 项素材？被引用项将自动受保护跳过。`)) return;
    setBatchBusy(true);
    let deleted = 0;
    const blocked = [];
    for (const id of selectedIds) {
      try { await api.deleteAsset(id); deleted += 1; }
      catch (error) { blocked.push(`${id.slice(0, 8)}: ${error.message || '受保护跳过'}`); }
    }
    setBatchBusy(false);
    setSelectedIds([]);
    await refreshAll();
    pushNotice(blocked.length ? `已删除 ${deleted} 项，${blocked.length} 项受引用保护未删` : `已安全删除 ${deleted} 项素材`, blocked.length > 0 && deleted === 0);
  };

  const handleBatchApply = async (event) => {
    event.preventDefault();
    if (!selectedIds.length || batchBusy) return;
    setBatchBusy(true);
    setBatchMessage('');
    let ok = 0;
    const failures = [];
    let refreshOk = true;
    for (const [index, id] of selectedIds.entries()) {
      try {
        const patch = {};
        if (batchForm.applyCategory) patch.category = batchForm.category;
        if (batchForm.applyFolder) patch.folder = batchForm.folder.trim();
        if (batchForm.applyVisibility) patch.visibility = batchForm.visibility;
        if (batchForm.applyStatus) patch.status = batchForm.status;
        if (Object.keys(patch).length) {
          const updated = await api.updateAsset(id, patch);
          if (updated?.storefrontRevalidate && !updated.storefrontRevalidate.ok) refreshOk = false;
        }
        if (batchForm.applyProductLink && batchForm.productId) {
          await api.addAssetLink(id, {
            targetType: 'product', targetId: batchForm.productId,
            role: batchForm.linkRole, channel: batchForm.linkChannel, sortOrder: index,
          });
        }
        ok += 1;
      } catch (error) { failures.push(`${id.slice(0, 8)}: ${error.message || '失败'}`); }
    }
    setBatchBusy(false);
    await refreshAll();
    if (failures.length === 0) {
      setBatchModalOpen(false);
      pushNotice(`已批量更新 ${ok} 项素材` + (refreshOk ? '' : '；官网缓存刷新未确认，请打开官网核对'), !refreshOk);
    } else setBatchMessage(`完成 ${ok} 项，失败 ${failures.length} 项：${failures.slice(0, 5).join('；')}`);
  };

  const copyAssetUrl = async (assetId) => {
    const link = `${window.location.origin}${api.assetUrl(assetId)}`;
    try { await navigator.clipboard.writeText(link); pushNotice('已复制资产直链'); }
    catch { pushNotice(`直链：${link}`, true); }
  };

  const handleSyncMasterData = async () => {
    if (syncingFolders) return;
    setSyncingFolders(true);
    try {
      let syncInfo = null;
      if (canEdit) {
        syncInfo = await api.syncVehicleAssetFolders();
      }
      await refreshAll();
      if (syncInfo) {
        const vehicleCount = syncInfo.syncedVehicles?.length || productOptions.length;
        const normalizedCount = Number(syncInfo.normalizedAssets || 0);
        pushNotice(
          normalizedCount > 0
            ? `主数据同步完成：已同步 ${vehicleCount} 款正常整车目录，并自动归档 ${normalizedCount} 项存量素材`
            : `主数据同步完成：已自动对齐 ${vehicleCount} 款正常整车目录`
        );
      } else {
        pushNotice('已刷新正常整车目录');
      }
    } catch (error) {
      pushNotice(error.message || '同步整车目录失败', true);
    } finally {
      setSyncingFolders(false);
    }
  };

  const openUploadWithContext = () => {
    const nextCat = activeScope.type === 'brand'
      ? 'page'
      : activeScope.type === 'cert'
        ? 'other'
        : sourceView === 'marketing'
          ? 'marketing'
          : sourceView === 'storefront' && !activeScope.productId
            ? 'page'
            : 'product';
    const nextOrig = sourceView === 'original' || Boolean(activeScope.productId);
    const nextShared = activeScope.type === 'shared';
    const contextUsage = activeScope.type === 'vehicleFolder' && activeScope.usageKey && activeScope.usageKey !== 'custom'
      ? activeScope.usageKey
      : '';
    const nextUsage = contextUsage || (activeUsage !== 'all' && activeUsage !== 'video' && activeUsage !== 'other_doc'
      ? activeUsage
      : nextOrig ? 'hero' : 'detail');
    const nextProductId = nextCat === 'product' && !nextShared
      ? (fixedProductId || activeScope.productId || productOptions[0]?.id || '')
      : '';
    const nextFolder = activeScope.type === 'vehicleFolder' && activeScope.folder
      ? activeScope.folder
      : computeAutoFolder({
          productFolderRoot: resolveProductFolderRoot(nextProductId),
          category: nextCat, usage: nextUsage, shared: nextShared, originalMode: nextOrig,
        });
    setUploadForm(prev => ({
      ...prev, category: nextCat, usage: nextUsage, shared: nextShared, originalMode: nextOrig,
      isAiGenerated: sourceView === 'ai',
      folder: nextFolder,
      folderManual: false,
      productId: nextProductId,
    }));
    setUploadResults([]);
    setUploadOpen(true);
  };

  const headerTitle = title || '素材资产中心 V2.0';

  return (
    <div className={`aw2-root${standalone ? ' aw2-root--standalone' : embedded ? ' aw2-root--embedded' : ''}`}>
      <header className="aw2-topbar">
        <div className="aw2-topbar__left">
          {!fixedProductId && (
            <button type="button" className="aw2-toggle-tree" onClick={() => setTreeCollapsed(v => !v)}>
              <IconSidebar />
              <span>目录树</span>
            </button>
          )}
          <h1 className="aw2-topbar__title">{headerTitle}</h1>
          <span className="aw2-topbar__badge">
            <span className="aw2-dot" style={storageHealth.ok ? undefined : { background: '#e59a24' }} />
            {storageHealth.ok ? '统一正式版 · R2 实时连接' : `统一正式版 · ${storageHealth.note}`}
          </span>
        </div>

        <div className="aw2-topbar__right">
          {!fixedProductId && (
            standalone
              ? <a href="/" className="aw2-btn aw2-btn--outline" style={{ textDecoration: 'none' }}>返回后台</a>
              : <a href="/admin/mall/assets-v2" className="aw2-btn aw2-btn--outline" style={{ textDecoration: 'none' }}>全屏打开</a>
          )}
          <button
            type="button"
            className={`aw2-btn aw2-btn--outline${batchMode ? ' is-active' : ''}`}
            onClick={() => {
              setBatchMode(v => {
                if (v) setSelectedIds([]);
                return !v;
              });
            }}
          >
            <IconCheckBatch />
            <span>{batchMode ? `退出批量 (${selectedIds.length})` : '批量管理'}</span>
          </button>
          {canEdit && (
            <button type="button" className="aw2-btn aw2-btn--primary" onClick={openUploadWithContext}>
              <IconUploadCloud />
              <span>上传新素材</span>
            </button>
          )}
        </div>
      </header>

      {notice.text && (
        <div className={`aw2-alert ${notice.error ? 'aw2-alert--error' : 'aw2-alert--ok'}`} role={notice.error ? 'alert' : 'status'}>
          <span>{notice.text}</span>
          <button type="button" aria-label="关闭提示" onClick={() => setNotice({ text: '', error: false })}>×</button>
        </div>
      )}

      <div className="aw2-layout">
        {!treeCollapsed && !fixedProductId && (
          <aside className="aw2-sidebar">
            <button
              type="button"
              className={`aw2-ai-banner${activeTree === 'review' ? ' is-active' : ''}`}
              onClick={() => { setActiveTree(activeTree === 'review' ? 'all' : 'review'); setPage(1); }}
            >
              <span className="aw2-ai-banner__icon"><IconSparkle /></span>
              <span className="aw2-ai-banner__info">
                <span className="aw2-ai-banner__title">待关联 / 待审核</span>
                <span className="aw2-ai-banner__subtitle">未绑定产品的素材（非通用）</span>
              </span>
              <span className="aw2-ai-banner__badge">{productIndex?.unclassified ?? 0}</span>
            </button>

            <div className="aw2-sidebar__group-head">
              <span className="aw2-sidebar__group-title">车型与资产目录</span>
              <button type="button" className="aw2-sidebar__sync-btn" disabled={syncingFolders} onClick={handleSyncMasterData}>
                {syncingFolders ? '同步中…' : '主数据同步'}
              </button>
            </div>

            <div className="aw2-folder-list">
              <button
                type="button"
                className={`aw2-folder-item${activeTree === 'all' ? ' is-active' : ''}`}
                onClick={() => { setActiveTree('all'); setPage(1); }}
              >
                <span className="aw2-folder-item__icon"><IconFolder /></span>
                <span className="aw2-folder-item__content">
                  <span className="aw2-folder-item__title">全部资产</span>
                  <span className="aw2-folder-item__desc">全量已入库正式资产</span>
                </span>
                <span className="aw2-folder-item__count">{productIndex?.total ?? total}</span>
              </button>

              {productOptions.map(product => {
                const isVehicleSelected = activeTree === `product:${product.id}`;
                const isSubSelected = activeScope.type === 'vehicleFolder' && activeScope.productId === product.id;
                const isExpanded = Boolean(expandedVehicles[product.id]);
                const subfolders = Array.isArray(product.subfolders) ? product.subfolders : [];
                return (
                  <div key={product.id} className="aw2-vehicle-group">
                    <div className="aw2-vehicle-row">
                      <button
                        type="button"
                        className={`aw2-folder-item${isVehicleSelected ? ' is-active' : ''}`}
                        onClick={() => {
                          setActiveTree(`product:${product.id}`);
                          setExpandedVehicles(prev => ({ ...prev, [product.id]: true }));
                          setPage(1);
                        }}
                      >
                        <span className="aw2-folder-item__icon"><IconBike /></span>
                        <span className="aw2-folder-item__content">
                          <span className="aw2-folder-item__title">{shortProductTitle(product)}</span>
                          <span className="aw2-folder-item__desc">{shortProductSubtitle(product)}</span>
                        </span>
                        <span className="aw2-folder-item__count">{product.total}</span>
                      </button>
                      {subfolders.length > 0 && (
                        <button
                          type="button"
                          className={`aw2-folder-chevron${isExpanded ? ' is-open' : ''}`}
                          aria-label={`${isExpanded ? '收起' : '展开'} ${shortProductTitle(product)} 子文件夹`}
                          aria-expanded={isExpanded}
                          onClick={e => {
                            e.stopPropagation();
                            setExpandedVehicles(prev => ({ ...prev, [product.id]: !prev[product.id] }));
                          }}
                        >
                          <IconChevronRight />
                        </button>
                      )}
                    </div>
                    {isExpanded && subfolders.length > 0 && (
                      <div className="aw2-subfolder-list">
                        {subfolders.map(sub => {
                          const subKey = `vfolder:${product.id}::${sub.key}::${sub.path}`;
                          const activeSub = isSubSelected && activeScope.folder === sub.path;
                          return (
                            <button
                              key={sub.path}
                              type="button"
                              className={`aw2-subfolder-item${activeSub ? ' is-active' : ''}`}
                              onClick={() => {
                                setActiveTree(subKey);
                                setActiveUsage(USAGE_TABS.some(t => t.key === sub.key) ? sub.key : 'all');
                                setPage(1);
                              }}
                              title={sub.path}
                            >
                              <IconFolder />
                              <span className="aw2-subfolder-item__label">{sub.label}</span>
                              <span className="aw2-subfolder-item__count">{sub.total}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                className={`aw2-folder-item${activeTree === 'shared' ? ' is-active' : ''}`}
                onClick={() => { setActiveTree('shared'); setPage(1); }}
              >
                <span className="aw2-folder-item__icon"><IconCube /></span>
                <span className="aw2-folder-item__content">
                  <span className="aw2-folder-item__title">通用素材</span>
                  <span className="aw2-folder-item__desc">通用零部件 / 跨车型共用</span>
                </span>
                <span className="aw2-folder-item__count">{productIndex?.shared ?? 0}</span>
              </button>

              <button
                type="button"
                className={`aw2-folder-item${activeTree === 'brand' ? ' is-active' : ''}`}
                onClick={() => { setActiveTree('brand'); setPage(1); }}
              >
                <span className="aw2-folder-item__icon"><IconStar /></span>
                <span className="aw2-folder-item__content">
                  <span className="aw2-folder-item__title">品牌资产</span>
                  <span className="aw2-folder-item__desc">品牌资产/* · 页面素材</span>
                </span>
                <span className="aw2-folder-item__count">{productIndex?.brand ?? productIndex?.categories?.page ?? 0}</span>
              </button>

              <button
                type="button"
                className={`aw2-folder-item${activeTree === 'cert' ? ' is-active' : ''}`}
                onClick={() => { setActiveTree('cert'); setPage(1); }}
              >
                <span className="aw2-folder-item__icon"><IconDoc /></span>
                <span className="aw2-folder-item__content">
                  <span className="aw2-folder-item__title">证书资料</span>
                  <span className="aw2-folder-item__desc">资质证书/* · 文档</span>
                </span>
                <span className="aw2-folder-item__count">{productIndex?.cert ?? 0}</span>
              </button>
            </div>

            <div className="aw2-storage-card">
              <div className="aw2-storage-card__head">
                <span className="aw2-storage-card__title">Cloudflare R2 存储</span>
                <span className="aw2-storage-card__status" style={storageHealth.ok ? undefined : { color: '#b45309' }}>
                  {storageHealth.ok ? '已连接' : storageHealth.note}
                </span>
              </div>
              <div className="aw2-storage-card__grid">
                <div className="aw2-storage-card__col">
                  <div className="aw2-storage-card__label">已入库资产</div>
                  <div className="aw2-storage-card__val">{productIndex?.total ?? total} 项</div>
                </div>
                <div className="aw2-storage-card__col">
                  <div className="aw2-storage-card__label">本页体积</div>
                  <div className="aw2-storage-card__val">{formatBytes(visiblePageBytes)}</div>
                </div>
              </div>
            </div>
          </aside>
        )}

        <main className="aw2-main">
          <div className="aw2-usage-bar">
            <div className="aw2-usage-tabs" role="tablist" aria-label="按素材用途筛选">
              {USAGE_TABS.map(tab => {
                const count = usageCounts[tab.key];
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={activeUsage === tab.key}
                    className={`aw2-usage-tab${activeUsage === tab.key ? ' is-active' : ''}`}
                    onClick={() => {
                      if (activeScope.type === 'vehicleFolder' && activeScope.productId) {
                        setActiveTree(`product:${activeScope.productId}`);
                      }
                      setActiveUsage(tab.key);
                      setPage(1);
                    }}
                  >
                    <span>{tab.label}</span>
                    {count !== undefined && <span className="aw2-usage-tab__count">{count}</span>}
                  </button>
                );
              })}
            </div>
            <div className="aw2-location-breadcrumb">
              当前位置：<strong>{breadcrumbText}</strong>
            </div>
          </div>

          <div className="aw2-filter-bar">
            <div className="aw2-search-input">
              <IconSearch />
              <input
                type="search"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="搜文件名、R2 Key、主数据 SKU..."
                aria-label="搜索素材"
              />
              {searchQuery && (
                <button type="button" className="aw2-clear-btn" aria-label="清空搜索" onClick={() => setSearchQuery('')}>×</button>
              )}
            </div>

            <div className="aw2-source-segments" role="group" aria-label="素材来源">
              {SOURCE_VIEWS.map(item => (
                <button
                  key={item.key}
                  type="button"
                  className={`aw2-segment-btn${sourceView === item.key ? ' is-active' : ''}`}
                  onClick={() => { setSourceView(item.key); setPage(1); }}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* 引用位置：首页/商品详情页从素材库取图，这里反查它们引用了哪些素材 */}
            <div className="aw2-select-wrapper">
              <select aria-label="按引用位置筛选" value={refView} onChange={e => { setRefView(e.target.value); setPage(1); }}>
                {REF_VIEWS.map(item => (
                  <option key={item.key || 'all'} value={item.key}>引用: {item.label}</option>
                ))}
              </select>
            </div>

            <div className="aw2-select-wrapper">
              <select aria-label="按市场筛选" value={marketFilter} onChange={e => { setMarketFilter(e.target.value); setPage(1); }}>
                {MARKET_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </div>

            <div className="aw2-select-wrapper">
              <select aria-label="按状态筛选" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }}>
                <option value="">状态: 全部状态</option>
                {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>状态: {opt.label}</option>)}
                <option value="__rework__">状态: 需回炉</option>
              </select>
            </div>

            <div className="aw2-view-switcher">
              <button type="button" className={`aw2-view-btn${viewMode === 'grid' ? ' is-active' : ''}`} onClick={() => setViewMode('grid')}>
                <IconGrid />
                <span>网格</span>
              </button>
              <button type="button" className={`aw2-view-btn${viewMode === 'list' ? ' is-active' : ''}`} onClick={() => setViewMode('list')}>
                <IconList />
                <span>列表</span>
              </button>
            </div>
          </div>

          {(batchMode || selectedIds.length > 0) && assets.length > 0 && (
            <div className="aw2-batch-bar">
              <label className="aw2-batch-bar__check">
                <input type="checkbox" checked={assets.length > 0 && assets.every(a => selectedIds.includes(a.id))} onChange={toggleSelectPage} />
                <span>全选当前页 ({assets.length})</span>
              </label>
              {selectedIds.length > 0 && (
                <div className="aw2-batch-bar__actions">
                  <span className="aw2-batch-bar__count">已选 {selectedIds.length} 项</span>
                  {canEdit && (
                    <button type="button" className="aw2-row-action" onClick={() => { setBatchMessage(''); setBatchModalOpen(true); }}>
                      批量归类 / 绑定车型
                    </button>
                  )}
                  <button type="button" className="aw2-row-action" onClick={handleBatchZip}>打包下载 ZIP</button>
                  {canEdit && (
                    <button type="button" className="aw2-row-action aw2-row-action--danger" disabled={batchBusy} onClick={handleBatchDelete}>
                      安全删除
                    </button>
                  )}
                  <button type="button" className="aw2-row-action" onClick={() => setSelectedIds([])}>清空选择</button>
                </div>
              )}
            </div>
          )}

          {listError && (
            <div className="aw2-alert aw2-alert--error" role="alert">
              <span>{listError}</span>
              <button type="button" onClick={loadAssets}>重试</button>
            </div>
          )}

          {loading ? (
            <div className="aw2-empty-state" role="status">
              <div className="aw2-empty-icon">⏳</div>
              <p>正在从云端资产库同步真实数据…</p>
            </div>
          ) : assets.length === 0 ? (
            <div className="aw2-empty-state">
              <div className="aw2-empty-icon"><IconFolder /></div>
              <h3>当前筛选条件下暂无素材</h3>
              <p>换筛选，或点「上传新素材」。</p>
              {canEdit && (
                <button type="button" className="aw2-btn aw2-btn--primary" onClick={openUploadWithContext}>
                  <IconUploadCloud />
                  <span>上传新素材</span>
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="aw2-grid">
              {assets.map(asset => {
                const selected = selectedIds.includes(asset.id);
                const transparent = isTransparentAsset(asset);
                const rework = isReworkAsset(asset);
                // 引用位置：首页 / 商品详情页 是否取用了这张素材（由服务端反查发布记录得出）
                const refPlaces = [];
                if (Number(asset.refs?.home) > 0) refPlaces.push('首页');
                if (Number(asset.refs?.detail) > 0) refPlaces.push('详情页');
                const isPhoto = asset.kind === 'image' && !transparent;
                return (
                  <article
                    key={asset.id}
                    className={`aw2-card${selected ? ' is-selected' : ''}`}
                    onClick={() => openDrawer(asset.id)}
                  >
                    <div className={`aw2-card__preview${transparent ? ' is-checkerboard' : ''}${isPhoto ? ' is-photo' : ''}`}>
                      {(batchMode || selected) && (
                        <button
                          type="button"
                          aria-label={`选择 ${asset.label || asset.fileName || asset.id}`}
                          className={`aw2-card__checkbox${selected ? ' is-checked' : ''}`}
                          onClick={e => toggleSelect(asset.id, e)}
                        >
                          {selected ? '✓' : ''}
                        </button>
                      )}
                      <div className="aw2-card__badges">
                        {asset.visibility === 'internal' && (
                          <span className="aw2-badge aw2-badge--private">
                            <IconLock />
                            <span>私有R2</span>
                          </span>
                        )}
                        <span className="aw2-badge aw2-badge--format">{formatFormatBadge(asset)}</span>
                      </div>
                      <AssetThumbnail asset={asset} cover={isPhoto} />
                    </div>

                    <div className="aw2-card__meta">
                      <div className="aw2-card__row">
                        <span className="aw2-folder-tag" title={asset.folder || '未归档'}>
                          {shortCardTag(asset)}
                        </span>
                        <span className="aw2-version-tag">
                          {asset.usageLabel && asset.usageLabel !== '未分类' ? asset.usageLabel : (asset.status === 'published' ? '正式生效' : '待归类')}
                        </span>
                      </div>
                      <div className="aw2-card__title" title={asset.label || asset.fileName}>
                        {asset.label || asset.fileName || asset.id}
                      </div>
                      <div className="aw2-card__footer">
                        <span className={`aw2-status-pill ${rework ? 'aw2-status-pill--rework' : asset.status === 'published' ? 'aw2-status-pill--published' : 'aw2-status-pill--private'}`}>
                          {rework ? '需回炉' : (STATUS_LABELS[asset.status] || asset.status)}
                        </span>
                        <div className="aw2-card__footer-actions">
                          {canEdit && (
                            <button
                              type="button"
                              className="aw2-rework-btn"
                              onClick={e => { e.stopPropagation(); openReworkModal(asset); }}
                            >
                              <IconBolt />
                              <span>回炉</span>
                            </button>
                          )}
                          <span className="aw2-ref-count" title="取用方：商品首页 / 商品详情页；素材归属车型来自整车产品信息">
                            {refPlaces.length ? `引用：${refPlaces.join(' · ')}` : '未被引用'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="aw2-list-view">
              <table className="aw2-table">
                <thead>
                  <tr>
                    <th style={{ width: 38 }}>选</th>
                    <th>预览</th>
                    <th>名称与目录</th>
                    <th>分类 / 用途</th>
                    <th>绑定产品</th>
                    <th>大小 / 状态</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {assets.map(asset => {
                    const selected = selectedIds.includes(asset.id);
                    const checkerboard = isTransparentAsset(asset);
                    const rework = isReworkAsset(asset);
                    return (
                      <tr key={asset.id} onClick={() => openDrawer(asset.id)} style={{ cursor: 'pointer' }}>
                        <td onClick={e => toggleSelect(asset.id, e)}>
                          <input type="checkbox" checked={selected} onChange={() => {}} />
                        </td>
                        <td>
                          <div className={`aw2-table-thumb${checkerboard ? ' is-checkerboard' : ''}`}>
                            <AssetThumbnail asset={asset} className="aw2-card__img" />
                          </div>
                        </td>
                        <td>
                          <div className="aw2-table-title">{asset.label || asset.fileName}</div>
                          <div className="aw2-table-key">{asset.folder || '未归档'} · {asset.fileName}</div>
                        </td>
                        <td>
                          <div>{CATEGORY_LABELS[asset.category] || asset.category}</div>
                          <div className="aw2-table-key">{asset.usageLabel || '未分类'}</div>
                        </td>
                        <td>
                          {asset.linkedProducts?.length ? asset.linkedProducts.map(p => shortProductTitle(p)).join(' / ') : (asset.shared ? '通用素材' : '未绑定')}
                        </td>
                        <td>
                          <div>{formatBytes(asset.sizeBytes)}</div>
                          <span className={`aw2-status-pill ${rework ? 'aw2-status-pill--rework' : asset.status === 'published' ? 'aw2-status-pill--published' : 'aw2-status-pill--private'}`}>
                            {rework ? '需回炉' : (STATUS_LABELS[asset.status] || asset.status)}
                          </span>
                        </td>
                        <td onClick={e => e.stopPropagation()}>
                          {canEdit && (
                            <button type="button" className="aw2-row-action aw2-row-action--rework" onClick={() => openReworkModal(asset)}>
                              回炉
                            </button>
                          )}
                          <button type="button" className="aw2-row-action" onClick={() => openDrawer(asset.id)}>
                            详情
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {total > pageSize && (
            <div className="aw2-pagination">
              <span>第 {page} / {pageCount} 页 · 共 {total} 项</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="aw2-btn aw2-btn--outline" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>上一页</button>
                <button type="button" className="aw2-btn aw2-btn--outline" disabled={page >= pageCount} onClick={() => setPage(p => Math.min(pageCount, p + 1))}>下一页</button>
              </div>
            </div>
          )}
        </main>
      </div>

      {drawerId && (
        <div className="aw2-drawer-overlay" onClick={() => setDrawerId('')}>
          <section className="aw2-drawer" aria-label="素材详情与分类编辑" onClick={e => e.stopPropagation()}>
            <header className="aw2-drawer__head">
              <div>
                <div className="aw2-drawer__eyebrow">ASSET · {drawerId.slice(0, 8)}</div>
                <h2>{drawerDetail?.label || drawerDetail?.fileName || '素材详情'}</h2>
              </div>
              <button type="button" className="aw2-drawer__close" aria-label="关闭" onClick={() => setDrawerId('')}>×</button>
            </header>

            <div className="aw2-drawer__tabs" role="tablist">
              <button type="button" role="tab" aria-selected={drawerTab === 'info'} className={`aw2-drawer__tab${drawerTab === 'info' ? ' is-active' : ''}`} onClick={() => setDrawerTab('info')}>基本信息与分类</button>
              <button type="button" role="tab" aria-selected={drawerTab === 'links'} className={`aw2-drawer__tab${drawerTab === 'links' ? ' is-active' : ''}`} onClick={() => setDrawerTab('links')}>关联绑定 ({(drawerDetail?.links?.length || 0) + (drawerDetail?.legacyRefCount || 0)})</button>
              <button type="button" role="tab" aria-selected={drawerTab === 'versions'} className={`aw2-drawer__tab${drawerTab === 'versions' ? ' is-active' : ''}`} onClick={() => setDrawerTab('versions')}>版本历史 ({drawerDetail?.versions?.length || 0})</button>
            </div>

            <div className="aw2-drawer__body">
              {drawerMessage.text && (
                <div className={`aw2-alert ${drawerMessage.error ? 'aw2-alert--error' : 'aw2-alert--ok'}`} style={{ marginBottom: 14 }}>
                  <span>{drawerMessage.text}</span>
                </div>
              )}

              {drawerLoading ? (
                <p>正在加载素材详细信息…</p>
              ) : !drawerDetail ? (
                <p>无法读取该素材详情。</p>
              ) : drawerTab === 'info' ? (
                <>
                  <div className={`aw2-drawer__preview${drawerCheckerboard ? ' is-checkerboard' : ''}`}>
                    {drawerDetail.kind === 'image' && <img className="aw2-drawer__img" src={api.assetUrl(drawerDetail.id)} alt={drawerDetail.label || drawerDetail.fileName} />}
                    {drawerDetail.kind === 'video' && <video src={api.assetUrl(drawerDetail.id)} controls style={{ maxWidth: '100%', maxHeight: '100%' }} />}
                    {drawerDetail.kind === 'other' && <a className="aw2-btn aw2-btn--outline" href={api.assetUrl(drawerDetail.id)} target="_blank" rel="noreferrer">打开文档预览 ({formatFormatBadge(drawerDetail)})</a>}
                  </div>

                  <div className="aw2-drawer__toolbar">
                    {drawerDetail.kind === 'image' && (
                      <label className="aw2-checker-toggle">
                        <input type="checkbox" checked={drawerCheckerboard} onChange={e => setDrawerCheckerboard(e.target.checked)} />
                        <span>棋盘格预览透明通道</span>
                      </label>
                    )}
                    <button type="button" className="aw2-row-action" onClick={() => copyAssetUrl(drawerDetail.id)}>复制直链</button>
                    <a className="aw2-row-action" href={api.assetUrl(drawerDetail.id, { download: true })} download>下载原文件</a>
                  </div>

                  <dl className="aw2-drawer__dl">
                    <div><dt>原始文件名</dt><dd>{drawerDetail.fileName || '—'}</dd></div>
                    <div><dt>格式与大小</dt><dd>{drawerDetail.contentType} · {formatBytes(drawerDetail.sizeBytes)}</dd></div>
                    <div><dt>更新时间</dt><dd>{formatDate(drawerDetail.updatedAt)}</dd></div>
                  </dl>

                  {canEdit && (
                    <form onSubmit={handleSaveEdit} style={{ marginTop: 18 }}>
                      <div className="aw2-form-group">
                        <label className="aw2-form-label">显示名称</label>
                        <input className="aw2-input" value={editForm.label} onChange={e => setEditForm(p => ({ ...p, label: e.target.value }))} />
                      </div>

                      <div className="aw2-form-grid">
                        <div className="aw2-form-group">
                          <label className="aw2-form-label">素材大类</label>
                          <select className="aw2-select" value={editForm.category} onChange={e => setEditForm(p => ({ ...p, category: e.target.value }))}>
                            {CATEGORY_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                          </select>
                        </div>
                        <div className="aw2-form-group">
                          <label className="aw2-form-label">用途快速归类</label>
                          <select
                            className="aw2-select"
                            value={editForm.usage}
                            onChange={e => {
                              const nextUsage = e.target.value;
                              setEditForm(p => ({
                                ...p, usage: nextUsage,
                                folder: nextUsage ? computeAutoFolder({
                                  productFolderRoot: resolveDetailVehicleRoot(drawerDetail),
                                  category: p.category, usage: nextUsage, shared: p.shared, originalMode: p.folder.startsWith('原始素材'),
                                }) : p.folder,
                              }));
                            }}
                          >
                            <option value="">自定义目录</option>
                            {USAGE_OPTIONS.map(opt => <option key={opt.key} value={opt.key}>{opt.label}</option>)}
                          </select>
                        </div>
                      </div>

                      <div className="aw2-form-group">
                        <label className="aw2-form-label">目录路径 (Folder)</label>
                        <input list="aw2-db-folder-list" className="aw2-input" value={editForm.folder} onChange={e => setEditForm(p => ({ ...p, folder: e.target.value }))} />
                        <div className="aw2-preset-row">
                          <button type="button" className="aw2-row-action" onClick={() => applyEditFolderPreset('original-hero')}>
                            {resolveDetailVehicleRoot(drawerDetail) ? `${resolveDetailVehicleRoot(drawerDetail)}/主图` : '原始素材/主图'}
                          </button>
                          <button type="button" className="aw2-row-action" onClick={() => applyEditFolderPreset('original-detail')}>
                            {resolveDetailVehicleRoot(drawerDetail) ? `${resolveDetailVehicleRoot(drawerDetail)}/详情页` : '原始素材/详情页'}
                          </button>
                          <button type="button" className="aw2-row-action" onClick={() => applyEditFolderPreset('original-transparent')}>
                            {resolveDetailVehicleRoot(drawerDetail) ? `${resolveDetailVehicleRoot(drawerDetail)}/透明底图` : '原始素材/透明底图'}
                          </button>
                          <button type="button" className="aw2-row-action" onClick={() => applyEditFolderPreset('page-hero')}>品牌资产/主图</button>
                          <button type="button" className="aw2-row-action" onClick={() => applyEditFolderPreset('page-detail')}>品牌资产/详情页</button>
                          <button type="button" className="aw2-row-action" onClick={() => applyEditFolderPreset('page-scene')}>品牌资产/场景图</button>
                          <button type="button" className="aw2-row-action" onClick={() => applyEditFolderPreset('shared')}>设为通用素材</button>
                        </div>
                      </div>

                      <div className="aw2-form-grid">
                        <div className="aw2-form-group">
                          <label className="aw2-form-label">可见性</label>
                          <select className="aw2-select" value={editForm.visibility} onChange={e => setEditForm(p => ({ ...p, visibility: e.target.value }))}>
                            {VISIBILITY_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                          </select>
                        </div>
                        <div className="aw2-form-group">
                          <label className="aw2-form-label">发布状态</label>
                          <p className="hint">前台素材须「公开」+「已发布」。</p>
                          <select className="aw2-select" value={editForm.status} onChange={e => setEditForm(p => ({ ...p, status: e.target.value }))}>
                            {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                          </select>
                        </div>
                      </div>

                      <div className="aw2-form-group">
                        <label className="aw2-form-label">标签 (逗号分隔)</label>
                        <input className="aw2-input" value={editForm.tagsText} onChange={e => setEditForm(p => ({ ...p, tagsText: e.target.value }))} />
                      </div>

                      <div className="aw2-form-grid">
                        <div className="aw2-form-group">
                          <label className="aw2-form-label">适用语言</label>
                          <input className="aw2-input" value={editForm.langsText} onChange={e => setEditForm(p => ({ ...p, langsText: e.target.value }))} placeholder="zh, en, de" />
                        </div>
                        <div className="aw2-form-group">
                          <label className="aw2-form-label">适用市场</label>
                          <input className="aw2-input" value={editForm.marketsText} onChange={e => setEditForm(p => ({ ...p, marketsText: e.target.value }))} placeholder="GLOBAL, EU, US" />
                        </div>
                      </div>

                      <div className="aw2-drawer__actions">
                        <button type="submit" className="aw2-btn aw2-btn--primary" disabled={drawerBusy}>{drawerBusy ? '保存中…' : '保存分类与属性'}</button>
                        <button type="button" className="aw2-btn aw2-btn--danger" disabled={drawerBusy} onClick={handleDeleteOne}>删除素材</button>
                      </div>
                    </form>
                  )}
                </>
              ) : drawerTab === 'links' ? (
                <>
                  <h4 style={{ margin: '0 0 10px' }}>已绑定业务对象 ({drawerDetail.links?.length || 0})</h4>
                  {drawerDetail.links?.length ? (
                    <ul className="aw2-ref-list">
                      {drawerDetail.links.map(link => (
                        <li key={link.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                          <div>
                            <strong>{link.targetLabel || link.targetId}</strong>
                            <span>{link.targetType} · 用途：{link.role} · 渠道：{link.channel}</span>
                          </div>
                          {canEdit && <button type="button" className="aw2-row-action aw2-row-action--danger" disabled={drawerBusy} onClick={() => handleRemoveLink(link.id)}>解除</button>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="aw2-tip-text">当前尚未绑定任何车型或 SKU。</p>
                  )}

                  {Number(drawerDetail.legacyRefCount || 0) > 0 && (
                    <div className="aw2-rework-protection-box" style={{ marginTop: 14 }}>
                      <div className="aw2-protection-icon">🛡</div>
                      <div className="aw2-protection-text">
                        <strong>线上页面引用保护中</strong>
                        <p>检测到 {drawerDetail.legacyRefCount} 条官网页面或商品发布记录正在引用此资产。</p>
                      </div>
                    </div>
                  )}

                  {canEdit && (
                    <form onSubmit={handleAddLink} style={{ marginTop: 20 }}>
                      <h4 style={{ margin: '0 0 10px' }}>新增关联车型 / SKU</h4>
                      <div className="aw2-form-grid">
                        <div className="aw2-form-group">
                          <label className="aw2-form-label">目标类型</label>
                          <select className="aw2-select" value={linkForm.targetType} onChange={e => setLinkForm(p => ({ ...p, targetType: e.target.value }))}>
                            <option value="product">车型 / 产品 (product)</option>
                            <option value="sku">具体配色 SKU (sku)</option>
                          </select>
                        </div>
                        <div className="aw2-form-group">
                          <label className="aw2-form-label">所属车型 / 产品</label>
                          <select className="aw2-select" value={linkForm.productId} onChange={e => setLinkForm(p => ({ ...p, productId: e.target.value, skuCode: '' }))}>
                            <option value="">请选择车型</option>
                            {productOptions.map(p => <option key={p.id} value={p.id}>{shortProductTitle(p)}</option>)}
                          </select>
                        </div>
                      </div>

                      {linkForm.targetType === 'sku' && (
                        <div className="aw2-form-group">
                          <label className="aw2-form-label">目标 SKU</label>
                          <select className="aw2-select" value={linkForm.skuCode} onChange={e => setLinkForm(p => ({ ...p, skuCode: e.target.value }))}>
                            <option value="">请选择 SKU</option>
                            {linkSkuOptions.map(s => <option key={s.code} value={s.code}>{s.code} ({s.colorCode || s.spec || '默认'})</option>)}
                          </select>
                        </div>
                      )}

                      <div className="aw2-form-grid">
                        <div className="aw2-form-group">
                          <label className="aw2-form-label">关联角色</label>
                          <select className="aw2-select" value={linkForm.role} onChange={e => setLinkForm(p => ({ ...p, role: e.target.value }))}>
                            {LINK_ROLES.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                          </select>
                        </div>
                        <div className="aw2-form-group">
                          <label className="aw2-form-label">分发渠道</label>
                          <select className="aw2-select" value={linkForm.channel} onChange={e => setLinkForm(p => ({ ...p, channel: e.target.value }))}>
                            {CHANNELS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                          </select>
                        </div>
                      </div>

                      <button type="submit" className="aw2-btn aw2-btn--primary" disabled={drawerBusy}>添加关联</button>
                    </form>
                  )}
                </>
              ) : (
                <>
                  {drawerDetail.frozenForDesign && <p className="hint">已被正式页/历史锁定；换图请上传新素材另存新版。</p>}
                  {canEdit && !drawerDetail.frozenForDesign && (
                    <div className="aw2-version-upload-box">
                      <label className="aw2-form-label">上传新版本文件（保留历史版本记录）</label>
                      <input className="aw2-input" value={replaceNote} onChange={e => setReplaceNote(e.target.value)} placeholder="更新说明（如：已去阴影 4K 净版）" style={{ marginBottom: 10 }} />
                      <input ref={replaceFileInputRef} type="file" hidden accept="image/*,video/mp4,video/webm,application/pdf" onChange={e => handleReplaceFile(e, null, false)} />
                      <button type="button" className="aw2-btn aw2-btn--outline" disabled={drawerBusy} onClick={() => replaceFileInputRef.current?.click()}>
                        {drawerBusy ? '上传中…' : '选择文件覆盖当前版本'}
                      </button>
                    </div>
                  )}
                  <div style={{ marginTop: 16 }}>
                    {(drawerDetail.versions || []).map(ver => (
                      <div key={ver.id || ver.version} className={`aw2-version-item${ver.isCurrent ? ' is-active' : ''}`}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <div><strong>v{ver.version}</strong>{ver.isCurrent && <span className="aw2-version-badge">当前版本</span>}</div>
                          <a className="aw2-row-action" href={api.assetUrl(drawerDetail.id, { version: ver.version, download: true })} download>下载此版</a>
                        </div>
                        <div className="aw2-table-key">{ver.fileName} · {formatBytes(ver.sizeBytes)} · {formatDate(ver.createdAt)}</div>
                        {ver.note && <div style={{ fontSize: 12, marginTop: 6, color: '#3f5247' }}>备注：{ver.note}</div>}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      )}

      {reworkAsset && (
        <div className="aw2-modal-overlay" onClick={() => !reworkBusy && setReworkAsset(null)}>
          <div className="aw2-modal" onClick={e => e.stopPropagation()}>
            <header className="aw2-modal__head">
              <div>
                <div className="aw2-modal__eyebrow">QUALITY REWORK · 素材质量回炉</div>
                <h3>标记质检问题或直接上传修复版</h3>
              </div>
              <button type="button" className="aw2-modal__close" aria-label="关闭" disabled={reworkBusy} onClick={() => setReworkAsset(null)}>×</button>
            </header>

            <div className="aw2-modal__body">
              <div className="aw2-rework-asset-brief">
                <div className="aw2-rework-asset-thumb">
                  <AssetThumbnail asset={reworkAsset} />
                </div>
                <div>
                  <strong>{reworkAsset.label || reworkAsset.fileName}</strong>
                  <p>{shortCardTag(reworkAsset)} · {formatBytes(reworkAsset.sizeBytes)}</p>
                </div>
              </div>

              <div className="aw2-form-group">
                <label className="aw2-form-label">选择缺陷标签（写入真实标签以便筛选复查）</label>
                <div className="aw2-defect-grid">
                  {REWORK_DEFECT_TAGS.map(tag => {
                    const checked = reworkDefects.includes(tag);
                    return (
                      <label key={tag} className={`aw2-defect-checkbox${checked ? ' is-checked' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={e => setReworkDefects(prev => (e.target.checked ? [...prev, tag] : prev.filter(x => x !== tag)))}
                        />
                        <span>{tag}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="aw2-form-group">
                <label className="aw2-form-label">修改备注 / 替换版本说明</label>
                <textarea className="aw2-form-textarea" value={reworkNote} onChange={e => setReworkNote(e.target.value)} placeholder="描述需调整的细节，如：后轮地面投影未去干净" />
              </div>

              <div className="aw2-rework-protection-box">
                <div className="aw2-protection-icon">🛡</div>
                <div className="aw2-protection-text">
                  <strong>线上引用安全保护</strong>
                  <p>
                    {(Number(reworkAsset.linkCount || 0) + Number(reworkAsset.legacyRefCount || 0)) > 0
                      ? '该素材已被官网页面或商品引用：标为「需回炉」不会中断线上显示。若已被正式页或历史版本锁定，请上传新素材，不覆盖旧版。'
                      : '当前暂无引用，标为「需回炉」将转为草稿状态等待重做。'}
                  </p>
                </div>
              </div>
            </div>

            <footer className="aw2-modal__footer">
              <input ref={reworkReplaceRef} type="file" hidden accept="image/*,video/mp4,video/webm,application/pdf" onChange={e => handleReplaceFile(e, reworkAsset, true)} />
              <button type="button" className="aw2-btn aw2-btn--outline" disabled={reworkBusy} onClick={() => reworkReplaceRef.current?.click()}>
                上传修复版覆盖
              </button>
              {isReworkAsset(reworkAsset) && (
                <button type="button" className="aw2-btn aw2-btn--warning" disabled={reworkBusy} onClick={() => handleSubmitRework(true)}>
                  质检通过 / 解除回炉
                </button>
              )}
              <button type="button" className="aw2-btn aw2-btn--danger" disabled={reworkBusy} onClick={() => handleSubmitRework(false)}>
                {reworkBusy ? '保存中…' : '确认回炉标记'}
              </button>
            </footer>
          </div>
        </div>
      )}

      {uploadOpen && (
        <div className="aw2-modal-overlay" onClick={() => !uploadBusy && setUploadOpen(false)}>
          <div className="aw2-modal aw2-modal--wide" onClick={e => e.stopPropagation()}>
            <header className="aw2-modal__head">
              <div>
                <div className="aw2-modal__eyebrow">UPLOAD · 实时上传至 R2</div>
                <h3>上传新素材到素材资产中心</h3>
              </div>
              <button type="button" className="aw2-modal__close" aria-label="关闭" disabled={uploadBusy} onClick={() => setUploadOpen(false)}>×</button>
            </header>

            <form onSubmit={handleUploadSubmit}>
              <div className="aw2-modal__body">
                <div
                  className={`aw2-dropzone${uploadDragging ? ' is-dragging' : ''}`}
                  onDragOver={e => { e.preventDefault(); setUploadDragging(true); }}
                  onDragLeave={() => setUploadDragging(false)}
                  onDrop={e => {
                    e.preventDefault();
                    setUploadDragging(false);
                    const dropped = Array.from(e.dataTransfer?.files || []);
                    if (dropped.length) setUploadFiles(prev => [...prev, ...dropped]);
                  }}
                >
                  <p><strong>拖拽多个图片 / 视频 / PDF 到此处</strong>，或点击下方选择文件</p>
                  <span>单张图片 / PDF 最大 10 MB，视频最大 30 MB；相同文件内容会自动去重并复用</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,application/pdf"
                    onChange={e => {
                      const picked = Array.from(e.target.files || []);
                      if (picked.length) setUploadFiles(prev => [...prev, ...picked]);
                      e.target.value = '';
                    }}
                  />
                </div>

                {uploadFiles.length > 0 && (
                  <div className="aw2-upload-queue">
                    <div className="aw2-upload-queue__head">
                      <span>已选 {uploadFiles.length} 个文件</span>
                      <button type="button" className="aw2-row-action" onClick={() => setUploadFiles([])}>清空队列</button>
                    </div>
                    {uploadFiles.map((file, idx) => (
                      <div key={`${file.name}-${idx}`} className="aw2-upload-queue__item">
                        <span>{file.name} ({formatBytes(file.size)})</span>
                        <button type="button" className="aw2-row-action" onClick={() => setUploadFiles(prev => prev.filter((_, i) => i !== idx))}>移除</button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="aw2-form-grid" style={{ marginTop: 14 }}>
                  <div className="aw2-form-group">
                    <label className="aw2-form-label">资产大类</label>
                    <select
                      className="aw2-select"
                      value={uploadForm.category}
                      onChange={e => {
                        const cat = e.target.value;
                        setUploadForm(p => {
                          const orig = cat === 'product' ? p.originalMode : false;
                          return {
                            ...p, category: cat, originalMode: orig,
                            folder: p.folderManual ? p.folder : computeAutoFolder({
                              productFolderRoot: resolveProductFolderRoot(fixedProductId || p.productId),
                              category: cat, usage: p.usage, shared: p.shared, originalMode: orig,
                            }),
                          };
                        });
                      }}
                    >
                      {CATEGORY_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  </div>
                  <div className="aw2-form-group">
                    <label className="aw2-form-label">用途分类</label>
                    <select
                      className="aw2-select"
                      value={uploadForm.usage}
                      onChange={e => {
                        const usage = e.target.value;
                        setUploadForm(p => ({
                          ...p, usage,
                          folder: p.folderManual ? p.folder : computeAutoFolder({
                            productFolderRoot: resolveProductFolderRoot(fixedProductId || p.productId),
                            category: p.category, usage, shared: p.shared, originalMode: p.originalMode,
                          }),
                        }));
                      }}
                    >
                      {USAGE_OPTIONS.map(opt => <option key={opt.key} value={opt.key}>{opt.label}</option>)}
                    </select>
                  </div>
                </div>

                <div className="aw2-form-grid">
                  <div className="aw2-form-group">
                    <label className="aw2-form-label">关联正常整车</label>
                    <select
                      className="aw2-select"
                      disabled={Boolean(fixedProductId)}
                      value={fixedProductId || uploadForm.productId}
                      onChange={e => {
                        const nextPid = e.target.value;
                        setUploadForm(p => ({
                          ...p, productId: nextPid,
                          folder: p.folderManual ? p.folder : computeAutoFolder({
                            productFolderRoot: resolveProductFolderRoot(nextPid),
                            category: p.category, usage: p.usage, shared: p.shared, originalMode: p.originalMode,
                          }),
                        }));
                      }}
                    >
                      <option value="">暂不绑定整车（进入待审核）</option>
                      {productOptions.map(p => <option key={p.id} value={p.id}>{shortProductTitle(p)}</option>)}
                    </select>
                  </div>
                  <div className="aw2-form-group">
                    <label className="aw2-form-label">目录路径（自动按 车型/用途 生成）</label>
                    <input list="aw2-db-folder-list" className="aw2-input" value={uploadForm.folder} onChange={e => setUploadForm(p => ({ ...p, folder: e.target.value, folderManual: true }))} />
                  </div>
                </div>

                <div className="aw2-checkbox-row">
                  <label>
                    <input
                      type="checkbox"
                      checked={uploadForm.originalMode}
                      onChange={e => {
                        const checked = e.target.checked;
                        setUploadForm(p => ({
                          ...p, category: checked ? 'product' : p.category, originalMode: checked, shared: checked ? false : p.shared,
                          folderManual: false,
                          folder: computeAutoFolder({
                            productFolderRoot: resolveProductFolderRoot(fixedProductId || p.productId),
                            category: checked ? 'product' : p.category, usage: p.usage, shared: false, originalMode: checked,
                          }),
                        }));
                      }}
                    />
                    <span>产品原始素材 (按 车型/用途 归档)</span>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={uploadForm.shared}
                      onChange={e => {
                        const checked = e.target.checked;
                        setUploadForm(p => ({
                          ...p, shared: checked, originalMode: checked ? false : p.originalMode,
                          folderManual: false,
                          folder: computeAutoFolder({
                            productFolderRoot: resolveProductFolderRoot(fixedProductId || p.productId),
                            category: p.category, usage: p.usage, shared: checked, originalMode: false,
                          }),
                        }));
                      }}
                    />
                    <span>设为通用素材</span>
                  </label>
                  <label>
                    <input type="checkbox" checked={uploadForm.isAiGenerated} onChange={e => setUploadForm(p => ({ ...p, isAiGenerated: e.target.checked }))} />
                    <span>AI 生成素材</span>
                  </label>
                </div>

                <div className="aw2-form-grid">
                  <div className="aw2-form-group">
                    <label className="aw2-form-label">名称前缀（留空用原文件名）</label>
                    <input className="aw2-input" value={uploadForm.labelPrefix} onChange={e => setUploadForm(p => ({ ...p, labelPrefix: e.target.value }))} placeholder="例如：ALSVID A1" />
                  </div>
                  <div className="aw2-form-group">
                    <label className="aw2-form-label">适用市场 (逗号分隔)</label>
                    <input className="aw2-input" value={uploadForm.marketsText} onChange={e => setUploadForm(p => ({ ...p, marketsText: e.target.value }))} placeholder="GLOBAL, EU, DE" />
                  </div>
                </div>

                <div className="aw2-form-grid">
                  <div className="aw2-form-group">
                    <label className="aw2-form-label">可见性</label>
                    <select className="aw2-select" value={uploadForm.visibility} onChange={e => setUploadForm(p => ({ ...p, visibility: e.target.value }))}>
                      {VISIBILITY_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  </div>
                  <div className="aw2-form-group">
                    <label className="aw2-form-label">发布状态</label>
                    <select className="aw2-select" value={uploadForm.status} onChange={e => setUploadForm(p => ({ ...p, status: e.target.value }))}>
                      {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  </div>
                </div>

                {uploadResults.length > 0 && (
                  <div className="aw2-progress-list">
                    {uploadResults.map((res, idx) => (
                      <div key={idx} className={`aw2-progress-item ${res.ok ? 'is-ok' : 'is-err'}`}>
                        <span>{res.fileName}</span>
                        <span>{res.ok ? (res.reused ? '✓ 秒传复用并已绑定' : '✓ 上传成功') : `✕ ${res.error}`}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <footer className="aw2-modal__footer">
                <button type="button" className="aw2-btn aw2-btn--outline" disabled={uploadBusy} onClick={() => setUploadOpen(false)}>关闭</button>
                <button type="submit" className="aw2-btn aw2-btn--primary" disabled={uploadBusy || uploadFiles.length === 0}>
                  {uploadBusy ? '正在上传…' : `开始上传 (${uploadFiles.length})`}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {batchModalOpen && (
        <div className="aw2-modal-overlay" onClick={() => !batchBusy && setBatchModalOpen(false)}>
          <div className="aw2-modal" onClick={e => e.stopPropagation()}>
            <header className="aw2-modal__head">
              <div>
                <div className="aw2-modal__eyebrow">BATCH EDIT · 已选 {selectedIds.length} 项</div>
                <h3>批量归类与绑定产品</h3>
              </div>
              <button type="button" className="aw2-modal__close" aria-label="关闭" disabled={batchBusy} onClick={() => setBatchModalOpen(false)}>×</button>
            </header>

            <form onSubmit={handleBatchApply}>
              <div className="aw2-modal__body">
                {batchMessage && <div className="aw2-alert aw2-alert--error">{batchMessage}</div>}
                <div className="aw2-batch-option">
                  <button type="button" className="aw2-btn aw2-btn--primary" onClick={() => setBatchForm(p => ({ ...p, applyVisibility: true, visibility: 'public', applyStatus: true, status: 'published' }))}>
                    一键确认发布（公开 + 已发布）
                  </button>
                  <p className="aw2-hint">详情图集草稿用这个：选中该车型全部图片 → 点此 → 保存。之后再到商品详情装修把图片加入主图并发布。</p>
                </div>

                <div className="aw2-batch-option">
                  <label className="aw2-batch-option__check">
                    <input type="checkbox" checked={batchForm.applyCategory} onChange={e => setBatchForm(p => ({ ...p, applyCategory: e.target.checked }))} />
                    <span>统一修改「资产大类」</span>
                  </label>
                  {batchForm.applyCategory && (
                    <select className="aw2-select" value={batchForm.category} onChange={e => setBatchForm(p => ({ ...p, category: e.target.value }))}>
                      {CATEGORY_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  )}
                </div>

                <div className="aw2-batch-option">
                  <label className="aw2-batch-option__check">
                    <input type="checkbox" checked={batchForm.applyFolder} onChange={e => setBatchForm(p => ({ ...p, applyFolder: e.target.checked }))} />
                    <span>统一修改「用途目录路径」</span>
                  </label>
                  {batchForm.applyFolder && (
                    <div className="aw2-form-grid">
                      <select
                        className="aw2-select"
                        value={batchForm.usage}
                        onChange={e => {
                          const usage = e.target.value;
                          setBatchForm(p => ({
                            ...p, usage,
                            folder: computeAutoFolder({
                              productFolderRoot: resolveProductFolderRoot(p.applyProductLink ? p.productId : ''),
                              category: p.category, usage, shared: p.shared, originalMode: p.originalMode,
                            }),
                          }));
                        }}
                      >
                        {USAGE_OPTIONS.map(opt => <option key={opt.key} value={opt.key}>{opt.label}</option>)}
                      </select>
                      <input className="aw2-input" value={batchForm.folder} onChange={e => setBatchForm(p => ({ ...p, folder: e.target.value }))} />
                    </div>
                  )}
                </div>

                <div className="aw2-batch-option">
                  <label className="aw2-batch-option__check">
                    <input type="checkbox" checked={batchForm.applyVisibility} onChange={e => setBatchForm(p => ({ ...p, applyVisibility: e.target.checked }))} />
                    <span>统一修改「可见性」</span>
                  </label>
                  {batchForm.applyVisibility && (
                    <select className="aw2-select" value={batchForm.visibility} onChange={e => setBatchForm(p => ({ ...p, visibility: e.target.value }))}>
                      {VISIBILITY_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  )}
                </div>

                <div className="aw2-batch-option">
                  <label className="aw2-batch-option__check">
                    <input type="checkbox" checked={batchForm.applyStatus} onChange={e => setBatchForm(p => ({ ...p, applyStatus: e.target.checked }))} />
                    <span>统一修改「发布状态」</span>
                  </label>
                  {batchForm.applyStatus && (
                    <select className="aw2-select" value={batchForm.status} onChange={e => setBatchForm(p => ({ ...p, status: e.target.value }))}>
                      {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  )}
                </div>

                <div className="aw2-batch-option">
                  <label className="aw2-batch-option__check">
                    <input type="checkbox" checked={batchForm.applyProductLink} onChange={e => setBatchForm(p => ({ ...p, applyProductLink: e.target.checked }))} />
                    <span>批量绑定到车型 / 产品</span>
                  </label>
                  {batchForm.applyProductLink && (
                    <div className="aw2-form-grid">
                      <select
                        className="aw2-select"
                        value={batchForm.productId}
                        onChange={e => {
                          const nextPid = e.target.value;
                          setBatchForm(p => ({
                            ...p, productId: nextPid,
                            folder: p.applyFolder
                              ? computeAutoFolder({
                                  productFolderRoot: resolveProductFolderRoot(nextPid),
                                  category: p.category, usage: p.usage, shared: p.shared, originalMode: p.originalMode,
                                })
                              : p.folder,
                          }));
                        }}
                      >
                        <option value="">选择车型</option>
                        {productOptions.map(p => <option key={p.id} value={p.id}>{shortProductTitle(p)}</option>)}
                      </select>
                      <select className="aw2-select" value={batchForm.linkRole} onChange={e => setBatchForm(p => ({ ...p, linkRole: e.target.value }))}>
                        {LINK_ROLES.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              <footer className="aw2-modal__footer">
                <button type="button" className="aw2-btn aw2-btn--outline" disabled={batchBusy} onClick={() => setBatchModalOpen(false)}>取消</button>
                <button type="submit" className="aw2-btn aw2-btn--primary" disabled={batchBusy}>{batchBusy ? '处理中…' : `应用到 ${selectedIds.length} 项`}</button>
              </footer>
            </form>
          </div>
        </div>
      )}
      <datalist id="aw2-db-folder-list">
        {[...new Set([
          ...productOptions.flatMap(v => (v.subfolders || []).map(s => s.path)),
          ...dbFolders.filter(f => f.folder).map(item => item.folder),
        ])].map(folderPath => <option key={folderPath} value={folderPath} />)}
      </datalist>
    </div>
  );
}
