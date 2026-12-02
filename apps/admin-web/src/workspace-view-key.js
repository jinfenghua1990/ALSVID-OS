export function workspaceViewKey(domain, view) {
  if (view.type === 'design-module-editor') {
    return `${domain}:${view.type}:${view.moduleId || view.id || ''}:${view.locale || ''}:${view.slug || ''}`;
  }
  return `${domain}:${view.type}:${view.kind || view.id || view.orderId || view.section || view.domain || ''}`;
}
