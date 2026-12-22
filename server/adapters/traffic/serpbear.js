'use strict';

const { adapterError, dateWindow, fetchJson } = require('./_http');

function createSerpBearAdapter({ fetchImpl } = {}) {
  return {
    async fetch({ config = {}, range = {} }) {
      const base = String(config.baseUrl || '').replace(/\/+$/, '');
      const apiKey = String(config.apiKey || '').trim();
      if (!base || !apiKey) throw adapterError('缺少 SerpBear baseUrl 或 apiKey', 400);
      const { start, end } = dateWindow(range);
      const res = await fetchJson(`${base}/api/keywords`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      }, fetchImpl);
      if (!res.ok) throw adapterError(`SerpBear 返回 HTTP ${res.status}`, 502);
      const list = Array.isArray(res.data?.keywords) ? res.data.keywords : Array.isArray(res.data) ? res.data : [];
      const ranked = list.map(k => ({
        keyword: k.keyword || k.term || '',
        position: Number.isFinite(Number(k.position)) ? Number(k.position) : null,
        device: k.device || 'desktop',
        country: k.country || 'DE',
        url: k.url || '',
      }));
      const validRanks = ranked.map(x => x.position).filter(p => p !== null && p > 0);
      const avgPosition = validRanks.length ? Number((validRanks.reduce((a, b) => a + b, 0) / validRanks.length).toFixed(2)) : null;

      return {
        rows: ranked.length,
        windowStart: start,
        windowEnd: end,
        metrics: {
          keywords: ranked.slice(0, 50),
          rank: avgPosition,
          trend: validRanks.length ? `已追踪 ${ranked.length} 个词，平均排名 #${avgPosition}` : `共 ${ranked.length} 个词待抓取排名`,
        },
      };
    },
  };
}

module.exports = { ...createSerpBearAdapter(), createSerpBearAdapter };
