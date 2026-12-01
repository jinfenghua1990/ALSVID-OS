'use strict';

const { adapterError, dateWindow, fetchJson } = require('./_http');

function createCloudflareAdapter({ fetchImpl } = {}) {
  return {
    async fetch({ config = {}, range = {} }) {
      const apiToken = String(config.apiToken || '').trim();
      const zoneId = String(config.zoneId || '').trim();
      if (!apiToken || !zoneId) throw adapterError('缺少 Cloudflare apiToken 或 zoneId', 400);
      const { start, end } = dateWindow(range);
      const query = `query ($zoneTag: string, $start: Date, $end: Date) {
        viewer {
          zones(filter: { zoneTag: $zoneTag }) {
            httpRequests1dGroups(limit: 90, filter: { date_geq: $start, date_leq: $end }) {
              sum { requests cachedRequests threats bytes cachedBytes }
            }
          }
        }
      }`;
      const res = await fetchJson('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { zoneTag: zoneId, start, end } }),
      }, fetchImpl);
      if (!res.ok || (Array.isArray(res.data?.errors) && res.data.errors.length)) {
        throw adapterError(`Cloudflare GraphQL 返回错误：${res.data?.errors?.[0]?.message || `HTTP ${res.status}`}`, 502);
      }
      const groups = res.data?.data?.viewer?.zones?.[0]?.httpRequests1dGroups || [];
      let requests = 0, cached = 0, blocked = 0;
      for (const g of groups) {
        requests += Number(g.sum?.requests || 0);
        cached += Number(g.sum?.cachedRequests || 0);
        blocked += Number(g.sum?.threats || 0);
      }
      const cacheHitRate = requests > 0 ? Number(((cached / requests) * 100).toFixed(2)) : 0;

      return {
        rows: groups.length,
        windowStart: start,
        windowEnd: end,
        metrics: { requests, cacheHitRate, blocked },
      };
    },
  };
}

module.exports = { ...createCloudflareAdapter(), createCloudflareAdapter };
