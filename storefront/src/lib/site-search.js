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
  return match.slice(0, 180);
}
