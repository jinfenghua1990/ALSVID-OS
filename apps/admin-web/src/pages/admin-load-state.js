export function readTodoCount(result, activeStatuses) {
  if (result?.status !== 'fulfilled' || !Array.isArray(result.value)) return null;
  return result.value.filter(row => activeStatuses.includes(row?.status)).length;
}

export function todoStatus(count) {
  if (count === null) return '读取失败';
  return count > 0 ? '需处理' : '已清空';
}

export function pricingReadState(result) {
  if (result?.schemaReady === false) return { status: 'missing', revision: 0 };
  if (result?.schemaReady !== true || !Number.isInteger(result.revision) || result.revision < 0) {
    return { status: 'error', revision: 0 };
  }
  return { status: 'ready', revision: result.revision };
}

export function pricingCloudStatus({ status, revision, saving = false }) {
  if (status === 'ready') {
    return { label: revision > 0 ? `云端配置 · 修订 ${revision}` : '可保存至云端 · 尚无共享配置', canSave: !saving };
  }
  const labels = {
    loading: '正在检查云端状态…',
    missing: '迁移 201 未应用 · 本地暂存',
    error: '云端读取失败 · 本地暂存',
  };
  return { label: labels[status] ?? labels.error, canSave: false };
}
