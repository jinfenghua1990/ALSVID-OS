'use strict';

const { adapterError, dateWindow, fetchJson } = require('./_http');

function createLighthouseAdapter({ fetchImpl } = {}) {
  return {
    async fetch({ config = {}, range = {} }) {
      const targetUrl = String(config.targetUrl || process.env.ALSVID_STOREFRONT_PUBLIC_ORIGIN || '').trim();
      if (!targetUrl || !/^https?:\/\//.test(targetUrl)) {
        throw adapterError('缺少检测网址：请设置 targetUrl 或 ALSVID_STOREFRONT_PUBLIC_ORIGIN', 400);
      }
      const { start, end } = dateWindow(range);
      const params = new URLSearchParams({ url: targetUrl, strategy: config.strategy || 'mobile' });
      if (config.apiKey) params.set('key', String(config.apiKey).trim());
      const res = await fetchJson(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`, {}, fetchImpl);
      if (!res.ok || !res.data?.lighthouseResult) {
        throw adapterError(`PageSpeed / Lighthouse 返回 HTTP ${res.status}`, 502);
      }
      const lr = res.data.lighthouseResult;
      const audits = lr.audits || {};
      const lcp = audits['largest-contentful-paint']?.numericValue ?? null;
      const inp = audits['interaction-to-next-paint']?.numericValue ?? audits['max-potential-fid']?.numericValue ?? null;
      const cls = audits['cumulative-layout-shift']?.numericValue ?? null;
      const score = lr.categories?.performance?.score != null ? Math.round(lr.categories.performance.score * 100) : null;

      return {
        rows: 1,
        windowStart: start,
        windowEnd: end,
        metrics: { lcp, inp, cls, score, targetUrl },
      };
    },
  };
}

function createCruxAdapter({ fetchImpl } = {}) {
  return {
    async fetch({ config = {}, range = {} }) {
      const apiKey = String(config.apiKey || '').trim();
      const origin = String(config.origin || process.env.ALSVID_STOREFRONT_PUBLIC_ORIGIN || '').trim();
      if (!apiKey) throw adapterError('缺少 CrUX apiKey', 400);
      if (!origin || !/^https?:\/\//.test(origin)) throw adapterError('缺少目标站 origin（请配置 ALSVID_STOREFRONT_PUBLIC_ORIGIN）', 400);
      const { start, end } = dateWindow(range);
      const res = await fetchJson(`https://chromeuxreport.googleapis.com/v1/records:queryRecord?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ origin }),
      }, fetchImpl);
      if (!res.ok || !res.data?.record?.metrics) {
        throw adapterError(`CrUX 返回 HTTP ${res.status}：${res.data?.error?.message || res.text.slice(0, 120)}`, 502);
      }
      const m = res.data.record.metrics;
      return {
        rows: 1,
        windowStart: start,
        windowEnd: end,
        metrics: {
          lcp: m.largest_contentful_paint?.percentiles?.p75 ?? null,
          inp: m.interaction_to_next_paint?.percentiles?.p75 ?? null,
          cls: m.cumulative_layout_shift?.percentiles?.p75 ?? null,
          origin,
        },
      };
    },
  };
}

module.exports = {
  lighthouse: createLighthouseAdapter(),
  crux: createCruxAdapter(),
  createLighthouseAdapter,
  createCruxAdapter,
};
