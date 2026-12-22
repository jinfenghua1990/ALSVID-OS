'use strict';

function adapterError(message, statusCode = 502) {
  return Object.assign(new Error(message), { statusCode });
}

function isoDate(value, fallbackDate = new Date()) {
  const date = value ? new Date(value) : fallbackDate;
  return Number.isNaN(date.getTime()) ? new Date().toISOString().slice(0, 10) : date.toISOString().slice(0, 10);
}

function dateWindow(range = {}) {
  const end = isoDate(range.end, new Date());
  const startDate = range.start ? new Date(range.start) : new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const start = isoDate(startDate);
  return { start, end };
}

async function fetchJson(url, options = {}, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') throw adapterError('当前运行环境不支持 fetch', 503);
  const { method = 'GET', headers = {}, body, timeoutMs = 15000 } = options;
  const response = await fetchImpl(url, {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text().catch(() => '');
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch (_) { data = null; }
  }
  return { ok: response.ok, status: response.status, data, text };
}

module.exports = { adapterError, isoDate, dateWindow, fetchJson };
