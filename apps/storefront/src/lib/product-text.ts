import type { Locale } from './alsvid-api';

// 商品文案呈现层清理：后台主档里混入的中文枚举、重复词（如 Mittelmotormotor）、
// 全角括号与单位粘连，在德/英文页直接露出会显得未完成。这里只做展示修正，
// 不改数值、不补参数；主档数据本身仍应在后台修正（见第二块完成报告）。
const ZH_TERMS: [RegExp, string, string][] = [
  [/彩色\s*LCD/g, 'Farb-LCD', 'Colour LCD'],
  [/智能充电器/g, 'Smart-Ladegerät', 'smart charger'],
  [/充电器/g, 'Ladegerät', 'charger'],
  [/碳纤维/g, 'Karbon', 'Carbon'],
  [/中置电机/g, 'Mittelmotor', 'mid motor'],
  [/后轮毂电机|后驱电机/g, 'Hinterradnabenmotor', 'rear hub motor'],
  [/电池/g, 'Akku', 'battery'],
  [/彩色/g, 'Farb', 'Colour'],
  [/寸/g, ' Zoll', ' inch'],
];

export function cleanProductText(text: string, locale: Locale): string {
  if (!text) return text;
  let value = String(text);
  // 重复词：Mittelmotormotor → Mittelmotor（字段值与模板词拼接的残留）
  value = value.replace(/\b(\w*motor)motor\b/gi, '$1');
  if (locale !== 'zh') {
    value = value
      .replace(/[（(]\s*(?:官网|官方|官方数据)\s*[）)]/g, '')
      .replace(/约\s*/g, locale === 'de' ? 'ca. ' : 'approx. ');
    for (const [pattern, de, en] of ZH_TERMS) {
      value = value.replace(pattern, locale === 'de' ? de : en);
    }
    value = value.replace(/（/g, ' (').replace(/）/g, ')').replace(/、/g, ', ');
  }
  // 单位粘连：378Wh Akku → 378-Wh-Akku（de）/ 378 Wh battery（en）；65km → 65 km
  if (locale === 'de') value = value.replace(/(\d+(?:[.,]\d+)?)\s*Wh\s+Akku/g, '$1-Wh-Akku');
  value = value
    .replace(/(\d)Wh\b/g, '$1 Wh')
    .replace(/(\d)km\b/g, '$1 km')
    .replace(/(\d)Ah\b/g, '$1 Ah');
  if (locale !== 'zh') value = value.replace(/(\d)W(?=[\s,.;:)]|$)/g, '$1 W');
  return value.replace(/[ \t]{2,}/g, ' ').trim();
}

// 参数值专用：额外处理德语小数逗号（22.5 kg → 22,5 kg），只动纯数值开头的值。
export function cleanSpecText(text: string, locale: Locale): string {
  let value = cleanProductText(text, locale);
  if (locale === 'de') value = value.replace(/^(\d+)\.(\d+)(\s|$)/, '$1,$2$3');
  return value;
}

// 值里是否已带该单位（避免「… 3 h (…)」再被拼上一个 h）。
export function specValueHasUnit(value: string, unit?: string): boolean {
  const u = (unit || '').trim();
  if (!u) return true;
  const escaped = u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[\\s(])${escaped}([\\s).,;]|$)`).test(value.trim());
}
