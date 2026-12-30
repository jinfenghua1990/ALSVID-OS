export function visibleComparisonIds(selectedIds: string[], visibleIds: string[]) {
  const visible = new Set(visibleIds);
  return selectedIds.filter((id) => visible.has(id));
}

export type ComparisonSpec = { label: string; value: string };

// 四款车型参数对比行：标签取各车型已公开参数的并集（按首次出现顺序），
// 某车型没有该参数时值为空字符串，呈现层标「—」，绝不补造数值。
// 标签比对忽略首尾空白与大小写，避免同一参数因录入差异拆成两行。
export function buildComparisonRows(products: { specifications?: ComparisonSpec[] }[]): { label: string; values: string[] }[] {
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const product of products) {
    for (const spec of product.specifications || []) {
      const label = String(spec.label || '').trim();
      const key = label.toLocaleLowerCase();
      if (!label || seen.has(key)) continue;
      seen.add(key);
      labels.push(label);
    }
  }
  return labels.map(label => ({
    label,
    values: products.map(product => {
      const hit = (product.specifications || []).find(spec => String(spec.label || '').trim().toLocaleLowerCase() === label.toLocaleLowerCase());
      return hit ? String(hit.value || '').trim() : '';
    }),
  }));
}
