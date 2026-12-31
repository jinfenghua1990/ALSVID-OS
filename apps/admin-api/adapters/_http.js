'use strict';
// 支付/流量适配器共用 HTTP 核心：此前两边各复制 adapterError 与 JSON 请求。
function adapterError(message, statusCode = 502) {
  return Object.assign(new Error(message), { statusCode });
}
async function requestJson(url, options = {}, fetchImpl = globalThis.fetch, defaultTimeoutMs = 12000) {
  if (typeof fetchImpl !== 'function') throw adapterError('当前运行环境不支持 fetch', 503);
  const { method = 'GET', headers = {}, body, timeoutMs = defaultTimeoutMs } = options;
  const response = await fetchImpl(url, { method, headers, body, signal: AbortSignal.timeout(timeoutMs) });
  const text = await response.text().catch(() => '');
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch (_) { data = null; } }
  return { ok: response.ok, status: response.status, data, text };
}
module.exports = { adapterError, requestJson };
