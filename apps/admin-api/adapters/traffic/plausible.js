'use strict';

const { adapterError, dateWindow, fetchJson } = require('./_http');

function createPlausibleAdapter({ fetchImpl } = {}) {
  return {
    async fetch({ config = {}, range = {} }) {
      const base = String(config.baseUrl || '').replace(/\/+$/, '');
      const siteId = String(config.siteId || '').trim();
      const token = String(config.apiToken || '').trim();
      if (!base || !siteId || !token) throw adapterError('缺少 Plausible 配置参数', 400);

      const { start, end } = dateWindow(range);
      const auth = { Authorization: `Bearer ${token}` };
      const common = `site_id=${encodeURIComponent(siteId)}&period=custom&date=${start},${end}`;

      const [agg, sources, devices, pages] = await Promise.all([
        fetchJson(`${base}/api/v1/stats/aggregate?${common}&metrics=visitors,pageviews,visits,bounce_rate`, { headers: auth }, fetchImpl),
        fetchJson(`${base}/api/v1/stats/breakdown?${common}&property=visit:source&limit=10`, { headers: auth }, fetchImpl),
        fetchJson(`${base}/api/v1/stats/breakdown?${common}&property=visit:device&limit=10`, { headers: auth }, fetchImpl),
        fetchJson(`${base}/api/v1/stats/breakdown?${common}&property=event:page&limit=10`, { headers: auth }, fetchImpl),
      ]);

      if (!agg.ok) throw adapterError(`Plausible 返回 HTTP ${agg.status}：${agg.text.slice(0, 120)}`, 502);
      const results = agg.data?.results || {};
      const sourceRows = Array.isArray(sources.data?.results) ? sources.data.results : [];
      const deviceRows = Array.isArray(devices.data?.results) ? devices.data.results : [];
      const pageRows = Array.isArray(pages.data?.results) ? pages.data.results : [];

      return {
        rows: sourceRows.length + deviceRows.length + pageRows.length,
        windowStart: start,
        windowEnd: end,
        metrics: {
          uv: results.visitors?.value ?? 0,
          pv: results.pageviews?.value ?? 0,
          sessions: results.visits?.value ?? 0,
          bounceRate: results.bounce_rate?.value ?? 0,
          sources: sourceRows,
          devices: deviceRows,
          landingPages: pageRows,
        },
      };
    },
  };
}

module.exports = { ...createPlausibleAdapter(), createPlausibleAdapter };
