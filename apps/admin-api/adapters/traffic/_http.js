'use strict';
const { adapterError, requestJson } = require('../_http');

function isoDate(value, fallbackDate = new Date()) {
  const date = value ? new Date(value) : fallbackDate;
  return Number.isNaN(date.getTime()) ? new Date().toISOString().slice(0, 10) : date.toISOString().slice(0, 10);
}
function dateWindow(range = {}) {
  const end = isoDate(range.end, new Date());
  const startDate = range.start ? new Date(range.start) : new Date(Date.now() - 30 * 24 * 3600 * 1000);
  return { start: isoDate(startDate), end };
}
// 流量适配器原默认超时 15s（支付为 12s），保持不变。
const fetchJson = (url, options, fetchImpl) => requestJson(url, options, fetchImpl, 15000);

module.exports = { adapterError, isoDate, dateWindow, fetchJson };
