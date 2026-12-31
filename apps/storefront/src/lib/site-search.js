// 查询参数清理：?q=a&q=b 时 Next 给出数组（旧实现 q.trim() 直接 500，线上已实测），
// 控制字符与多余空白一并去掉，长度上限与搜索框 maxLength 一致。
export function normalizeSiteSearchQuery(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

export function siteSearchTextValues(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(siteSearchTextValues);
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, child]) => /^(id|url|href|imageId|videoId|mediaId|slug)$/i.test(key) || /(id|uuid)$/i.test(key) ? [] : siteSearchTextValues(child));
  return [];
}

export function siteSearchRows(rows, locale) {
  return rows.filter(row => row.locale === locale && row.path !== '/');
}

export function siteSearchBatches(rows, size = 5) {
  if (!Number.isSafeInteger(size) || size < 1) throw new RangeError('Batch size must be a positive integer');
  const batches = [];
  for (let index = 0; index < rows.length; index += size) batches.push(rows.slice(index, index + size));
  return batches;
}

export function siteSearchExcerpt(values, query) {
  const needle = query.toLocaleLowerCase();
  const match = values.find(value => value.toLocaleLowerCase().includes(needle)) || '';
  if (match.length <= 180) return match;
  // 摘录以命中处为中心，否则长文命中在后段时摘录里根本看不到关键词。
  const at = match.toLocaleLowerCase().indexOf(needle);
  const start = Math.max(0, Math.min(at - 60, match.length - 180));
  const head = start > 0 ? '…' : '';
  const tail = start + 180 < match.length ? '…' : '';
  return head + match.slice(start, start + 180 - head.length - tail.length) + tail;
}
