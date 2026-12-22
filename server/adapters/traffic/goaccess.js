'use strict';

const { adapterError, dateWindow, fetchJson } = require('./_http');

function createGoAccessAdapter({ fetchImpl } = {}) {
  return {
    async fetch({ config = {}, range = {} }) {
      const reportUrl = String(config.reportUrl || '').trim();
      if (!reportUrl) throw adapterError('缺少 GoAccess reportUrl', 400);
      const { start, end } = dateWindow(range);
      const res = await fetchJson(reportUrl, {}, fetchImpl);
      if (!res.ok || !res.data) throw adapterError(`GoAccess 报告读取失败（HTTP ${res.status}）`, 502);
      const general = res.data.general || {};
      const statusCodes = res.data.status_codes?.data || [];
      const crawlers = res.data.browsers?.data?.filter(b => /bot|crawler|spider|googlebot|bing/i.test(String(b.data || ''))) || [];

      return {
        rows: statusCodes.length + crawlers.length,
        windowStart: start,
        windowEnd: end,
        metrics: {
          requests: Number(general.total_requests || 0),
          statusCodes: statusCodes.slice(0, 20),
          crawlers: crawlers.slice(0, 20),
        },
      };
    },
  };
}

module.exports = { ...createGoAccessAdapter(), createGoAccessAdapter };
