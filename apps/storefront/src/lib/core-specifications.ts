import type { PerformanceSpec } from './alsvid-api';

type TemplateSpecs = {
  performanceSpecs?: PerformanceSpec[];
  performanceSlots?: (PerformanceSpec | null)[];
  masterSpecs?: PerformanceSpec[];
};

export function resolveCoreSpecifications(template: TemplateSpecs | null, codes?: (string | null)[]) {
  if (!codes) return template?.performanceSpecs ?? [];
  const explicit = new Set(codes);
  const rows = template?.masterSpecs ?? [];
  return codes.flatMap((code, index) => {
    const spec = code === null ? template?.performanceSlots?.[index] : rows.find(row => row.code === code);
    if (!spec || (code === null && explicit.has(spec.code))) return [];
    return [spec];
  });
}
