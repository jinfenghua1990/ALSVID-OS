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

const LEGACY_HOME_MODULES = [
  'ALSVID-G03-01',
  'ALSVID-G03-02',
  'ALSVID-G03-03',
  'ALSVID-G03-04',
  'ALSVID-G03-05',
];

const HOME_COPY = {
  zh: { models: '精选车型', specifications: '公开技术参数' },
  en: { models: 'Selected models', specifications: 'Published specifications' },
  de: { models: 'Ausgewählte Modelle', specifications: 'Veröffentlichte technische Daten' },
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

  const duplicate = block => ({ ...block, id: makeId() });
  const copyForModule = (block, moduleId) => ({ ...duplicate(block), moduleId, visible: block.visible !== false });
  const productIds = orderedVehicles.map(vehicle => vehicle.productId);
  const generated = [
    copyForModule(legacy[0], 'ALSVID-H01'),
    {
      id: makeId(), moduleId: 'ALSVID-H02', componentKey: 'productGallery', schemaVersion: 1,
      visible: true, props: { heading: HOME_COPY[locale].models }, bindings: { productIds }, sharedRef: null,
    },
    {
      id: makeId(), moduleId: 'ALSVID-H03', componentKey: 'comparison', schemaVersion: 1,
      visible: true, props: { heading: HOME_COPY[locale].specifications }, bindings: { productIds }, sharedRef: null,
    },
    copyForModule(legacy[4], 'ALSVID-H04'),
  ];

  const retained = source.map(block => LEGACY_HOME_MODULES.includes(block.moduleId)
    ? { ...block, visible: false }
    : block);
  return [...retained, ...generated];
}
