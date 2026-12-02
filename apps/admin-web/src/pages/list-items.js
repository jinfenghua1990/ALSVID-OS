export function moveListItem(items, index, offset) {
  const target = index + offset;
  if (!Array.isArray(items) || target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
