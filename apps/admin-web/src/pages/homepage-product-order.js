export function orderHomepageProductIds(currentIds, selectedIds) {
  const selected = new Set(selectedIds);
  const current = Array.isArray(currentIds) ? currentIds : [];
  return [
    ...current.filter(id => selected.has(id)),
    ...selectedIds.filter(id => !current.includes(id)),
  ];
}

export function moveHomepageProduct(ids, index, offset) {
  const target = index + offset;
  if (!Array.isArray(ids) || target < 0 || target >= ids.length) return ids;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
