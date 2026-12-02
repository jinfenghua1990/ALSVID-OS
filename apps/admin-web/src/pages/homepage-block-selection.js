// 不把已属于其他模块的内容当作当前模块编辑；旧版无编号内容仅在槽位和类型一致时复用。
export function selectHomepageBlock(blocks, moduleId, slot, allowed) {
  const rows = Array.isArray(blocks) ? blocks : [];
  const matches = rows.filter(row => row.moduleId === moduleId);
  if (matches.length === 1) return { block: matches[0], ambiguous: false };
  if (matches.length > 1) return { block: null, ambiguous: true };
  const unassigned = rows.filter(row => !row.moduleId && allowed.includes(row.componentKey));
  if (unassigned.length === 1 && rows[slot] === unassigned[0]) return { block: unassigned[0], ambiguous: false };
  return { block: null, ambiguous: unassigned.length > 0 };
}

export function migrateHomepageH03Block(block, makeId, locale = 'zh') {
  if (!block || typeof makeId !== 'function') throw Error('H03 迁移参数无效');
  return [
    {
      ...block,
      componentKey: 'features',
      schemaVersion: 1,
      visible: block.visible !== false,
      props: { heading: HOME_COPY[locale]?.technology || HOME_COPY.zh.technology, items: [] },
      bindings: {},
      sharedRef: null,
    },
    { ...block, id: makeId(), moduleId: '', visible: false },
  ];
}

const LEGACY_HOME_MODULES = [
  'ALSVID-G03-01',
  'ALSVID-G03-02',
  'ALSVID-G03-03',
  'ALSVID-G03-04',
  'ALSVID-G03-05',
];

const HOME_COPY = {
  zh: { models: '精选车型', technology: '核心技术与产品优势' },
  en: { models: 'Selected models', technology: 'Core technology and product advantages' },
  de: { models: 'Ausgewählte Modelle', technology: 'Kerntechnologien und Produktvorteile' },
};

const MODEL_ORDER = ['a1 ultra', 'l1 pro', 'a1', 'l1'];

function modelKey(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function prepareHomepageModuleDraft(blocks, vehicles, locale, makeId) {
  const source = Array.isArray(blocks) ? blocks : [];
  if (!HOME_COPY[locale] || typeof makeId !== 'function') throw Error('首页草稿参数无效');
  if (source.some(block => /^ALSVID-H0[1-4]$/.test(block.moduleId || ''))) throw Error('首页草稿已包含 H01—H04 模块');

  const legacy = LEGACY_HOME_MODULES.map(moduleId => {
    const matches = source.filter(block => block.moduleId === moduleId);
    return matches.length === 1 && matches[0].componentKey === 'hero' ? matches[0] : null;
  });
  if (legacy.some(block => !block)) throw Error('未找到完整且唯一的五个旧版首页车型/品牌区块');

  const available = Array.isArray(vehicles) ? vehicles : [];
  const orderedVehicles = MODEL_ORDER.map(model => {
    const matches = available.filter(vehicle => modelKey(vehicle.model) === model);
    return matches.length === 1 ? matches[0] : null;
  });
  if (orderedVehicles.some(vehicle => !vehicle?.productId) || new Set(orderedVehicles.map(vehicle => vehicle.productId)).size !== 4) {
    throw Error('当前公开车型未能唯一匹配 A1 Ultra、L1 PRO、A1、L1；未生成草稿');
  }

  // 继续展示的区块保留身份。旧首屏的交互展示依赖原区块 ID。
  const copyForModule = (block, moduleId) => ({ ...block, moduleId, visible: block.visible !== false });
  const productIds = orderedVehicles.map(vehicle => vehicle.productId);
  const generated = [
    copyForModule(legacy[0], 'ALSVID-H01'),
    {
      id: makeId(), moduleId: 'ALSVID-H02', componentKey: 'productGallery', schemaVersion: 1,
      visible: true, props: { heading: HOME_COPY[locale].models }, bindings: { productIds }, sharedRef: null,
    },
    {
      id: makeId(), moduleId: 'ALSVID-H03', componentKey: 'features', schemaVersion: 1,
      visible: true, props: { heading: HOME_COPY[locale].technology, items: [] }, bindings: {}, sharedRef: null,
    },
    copyForModule(legacy[4], 'ALSVID-H04'),
  ];

  const reusedIds = new Set([legacy[0].id, legacy[4].id]);
  const retained = source.map(block => LEGACY_HOME_MODULES.includes(block.moduleId)
    ? { ...block, id: reusedIds.has(block.id) ? makeId() : block.id, visible: false }
    : block);
  return [...retained, ...generated];
}
export const HOMEPAGE_COMPONENT_CHOICES = {
  'ALSVID-H01': [['hero', '首屏主视觉'], ['video', '视频主视觉'], ['carousel', '图片轮播']],
  'ALSVID-H02': [['productGallery', '四款在售车型']],
  'ALSVID-H03': [['features', '核心技术与产品优势']],
  'ALSVID-H04': [['hero', '品牌主张'], ['article', '品牌故事'], ['twoColumn', '场景图文']],
};

export function homepageModuleIdsForComponent(componentKey) {
  return Object.entries(HOMEPAGE_COMPONENT_CHOICES)
    .filter(([, choices]) => choices.some(([key]) => key === componentKey))
    .map(([moduleId]) => moduleId);
}
