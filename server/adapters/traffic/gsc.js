'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { adapterError, dateWindow, fetchJson } = require('./_http');

const DEFAULT_KEY_PATH = path.join(os.homedir(), '.config', 'alsvid', 'gsc-reader-key.json');

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function loadServiceAccountKey(config = {}, keyPath = DEFAULT_KEY_PATH) {
  if (config.serviceAccountKey) {
    if (typeof config.serviceAccountKey === 'object') return config.serviceAccountKey;
    try { return JSON.parse(String(config.serviceAccountKey)); } catch { throw adapterError('GSC serviceAccountKey JSON 格式无效', 400); }
  }
  if (fs.existsSync(keyPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
      if (!config.serviceAccountEmail || parsed.client_email === config.serviceAccountEmail) return parsed;
    } catch (_) {}
  }
  throw adapterError('未找到匹配的 GSC 服务账号私钥 JSON，请配置 serviceAccountKey 或放置 ~/.config/alsvid/gsc-reader-key.json', 400);
}

async function getGoogleAccessToken(keyObj, fetchImpl) {
  const email = keyObj.client_email;
  const privateKey = keyObj.private_key;
  if (!email || !privateKey) throw adapterError('服务账号密钥缺少 client_email 或 private_key', 400);
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: email,
    scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    aud: keyObj.token_uri || 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const signature = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${claim}`), privateKey).toString('base64url');
  const assertion = `${header}.${claim}.${signature}`;

  const tokenRes = await fetchJson(keyObj.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  }, fetchImpl);
  if (!tokenRes.ok || !tokenRes.data?.access_token) {
    throw adapterError(`GSC 获取 OAuth 令牌失败（HTTP ${tokenRes.status}）`, 502);
  }
  return tokenRes.data.access_token;
}

function createGscAdapter({ fetchImpl, keyPath } = {}) {
  return {
    async fetch({ config = {}, range = {} }) {
      const propertyUrl = String(config.propertyUrl || '').trim();
      if (!propertyUrl) throw adapterError('缺少 GSC propertyUrl', 400);
      const keyObj = loadServiceAccountKey(config, keyPath);
      const token = await getGoogleAccessToken(keyObj, fetchImpl);
      const { start, end } = dateWindow(range);
      const endpoint = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(propertyUrl)}/searchAnalytics/query`;
      const query = (dimensions, rowLimit = 20) => fetchJson(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate: start, endDate: end, dimensions, rowLimit }),
      }, fetchImpl);

      const [overall, queries, pages, countries, devices] = await Promise.all([
        query([], 1),
        query(['query'], 20),
        query(['page'], 20),
        query(['country'], 10),
        query(['device'], 5),
      ]);
      if (!overall.ok) throw adapterError(`GSC 接口返回 HTTP ${overall.status}：${overall.text.slice(0, 120)}`, 502);
      const summaryRow = overall.data?.rows?.[0] || {};
      const qRows = queries.data?.rows || [];
      const pRows = pages.data?.rows || [];
      const cRows = countries.data?.rows || [];
      const dRows = devices.data?.rows || [];

      return {
        rows: qRows.length + pRows.length + cRows.length + dRows.length,
        windowStart: start,
        windowEnd: end,
        metrics: {
          clicks: summaryRow.clicks ?? 0,
          impressions: summaryRow.impressions ?? 0,
          ctr: summaryRow.ctr ?? 0,
          position: summaryRow.position ?? 0,
          queries: qRows,
          pages: pRows,
          countries: cRows,
          devices: dRows,
        },
      };
    },
  };
}

module.exports = { ...createGscAdapter(), createGscAdapter, loadServiceAccountKey };
