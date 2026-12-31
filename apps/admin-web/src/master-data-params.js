// 整车主数据深度参数清单（补录框架的唯一口径）。
// 这里只定义「应该录哪些参数」，不带任何数值：缺失一律标「待录入」，禁止编造。
// 与 apps/admin-api/master-data-params.js 保持同一清单（单测交叉核对）。
// 字段字典（fields 表）里已有的 code 用字典定义渲染；字典未建的 code 先落 specs JSON，
// 待维护窗口建字典后再挂 shop_visible 对外展示。
export const DEEP_PARAM_GROUPS = [
  { key: 'battery', title: '动力电池系统', sub: 'Battery System', params: [
    ['battery_form', '电池形态'], ['electrical_voltage', '标称电压', 'V', 'number'],
    ['battery_capacity', '电池容量', 'Wh', 'number'], ['battery_capacity_ah', '电池容量', 'Ah', 'number'],
    ['battery_cell_brand', '电芯品牌'], ['battery_ip_rating', '电池防护等级'],
    ['range', '续航里程', 'km'], ['battery_charge_time', '充电时间'],
    ['battery_weight', '电池重量', 'kg', 'number'], ['charger_spec', '充电器规格'],
    ['extended_battery', '增程电池'], ['battery_certs', '电池认证'],
  ] },
  { key: 'frame', title: '车身车架与几何', sub: 'Frame & Geometry', params: [
    ['frame_material', '车架材质'], ['folding_structure', '折叠结构'],
    ['wheelbase', '轴距', 'cm', 'number'], ['unfolded_size', '展开尺寸'],
    ['folded_size', '折叠尺寸'], ['standover_height', '低跨跨高', 'cm', 'number'],
    ['seat_height_min', '座高下限', 'cm', 'number'], ['seat_height_max', '座高上限', 'cm', 'number'],
    ['weight_chain', '整备重量（链条款）', 'kg', 'number'], ['weight_belt', '整备重量（皮带款）', 'kg', 'number'],
    ['rider_height', '建议身高'], ['max_rider_load', '最大骑手承重', 'kg', 'number'],
    ['surface_finish', '表面处理'],
  ] },
  { key: 'motor', title: '电机动力与电控', sub: 'Drive & Motor · EN 15194', params: [
    ['drive_type', '驱动形式'], ['motor_brand', '电机品牌'], ['motor_model', '电机型号'],
    ['rated_power_w', '额定功率', 'W', 'number'], ['max_torque', '最大扭矩', 'Nm', 'number'],
    ['max_assist_speed_kmh', '助力切断时速', 'km/h', 'number'],
    ['pedal_sensor', '传感方式'], ['throttle_mode', '纯电油门模式'], ['display_spec', '仪表规格'],
  ] },
  { key: 'drivetrain', title: '传动与机械变速', sub: 'Drivetrain', params: [
    ['transmission', '传动系统'], ['transmission_set', '变速套件'], ['chain_belt_spec', '链条/皮带规格'],
  ] },
  { key: 'brake', title: '制动、避震与轮组', sub: 'Brakes, Suspension & Wheels', params: [
    ['brakes', '制动系统'], ['brake_model', '制动型号'],
    ['rotor_front', '前碟盘'], ['rotor_rear', '后碟盘'],
    ['front_suspension', '前避震'], ['rear_suspension', '后避震'],
    ['wheel_size', '轮径'], ['tire_spec', '轮胎规格'], ['tire_brand', '轮胎品牌'],
    ['tire_model', '轮胎型号'], ['tire_type', '轮胎类型'],
  ] },
  { key: 'package', title: '包装与物流', sub: 'Packaging & Logistics', params: [
    ['package_size', '包装尺寸'], ['package_weight', '包装重量', 'kg', 'number'],
  ] },
];

export const COMPLIANCE_PARAM_CODES = ['compliance_standard', 'certification', 'street_legal_eu'];

export const DEEP_PARAMS = DEEP_PARAM_GROUPS.flatMap(group =>
  group.params.map(([code, nameZh, unit = '', type = 'text']) => ({ code, nameZh, unit, type, group: group.key })));

const PLACEHOLDER_VALUES = new Set(['待录入', '待补充', '待确认', '—', '-', 'n/a', 'na', 'null', 'undefined', 'false']);
// 已填判定（前后端同一口径）：空/占位词/零的各种写法/负数/对象数组都不算已填；
// number 型参数须有限且 >0；布尔值是明确答复，算已填。
const isFilled = (value, param) => {
  if (typeof value === 'boolean') return param?.type !== 'number';
  if (value == null || typeof value === 'object') return false;
  const text = String(value).trim();
  if (!text || PLACEHOLDER_VALUES.has(text.toLowerCase())) return false;
  if (param?.type === 'number') { const n = Number(text); return Number.isFinite(n) && n > 0; }
  if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(text) && Number(text) <= 0) return false;
  return true;
};

// 完整度：只数清单内参数；空值与 0 占位都算待录入（0 不是实测值）。
export function paramCompleteness(specs) {
  const source = specs && typeof specs === 'object' ? specs : {};
  const missing = DEEP_PARAMS.filter(param => !isFilled(source[param.code], param));
  return {
    total: DEEP_PARAMS.length,
    filled: DEEP_PARAMS.length - missing.length,
    missing,
    missingByGroup: Object.fromEntries(DEEP_PARAM_GROUPS.map(group =>
      [group.key, missing.filter(param => param.group === group.key).length])),
  };
}

export const isParamFilled = isFilled;
