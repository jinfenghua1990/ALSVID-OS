export function visibleComparisonIds(selectedIds: string[], visibleIds: string[]) {
  const visible = new Set(visibleIds);
  return selectedIds.filter((id) => visible.has(id));
}
