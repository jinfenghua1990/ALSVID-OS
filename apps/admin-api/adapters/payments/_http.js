'use strict';

const crypto = require('node:crypto');

function adapterError(message, statusCode = 502) {
  return Object.assign(new Error(message), { statusCode });
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  return crypto.timingSafeEqual(Buffer.from(a.toLowerCase(), 'hex'), Buffer.from(b.toLowerCase(), 'hex'));
}

function hmacSha256Hex(secret, message) {
  return crypto.createHmac('sha256', String(secret || '')).update(message).digest('hex');
}

function encodeForm(fields) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(fields || {})) {
    if (value === undefined || value === null || value === '') continue;
    params.append(key, String(value));
  }
  return params.toString();
}

async function requestJson(url, options = {}, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') throw adapterError('当前运行环境不支持 fetch', 503);
  const { method = 'GET', headers = {}, body, timeoutMs = 12000 } = options;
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

function resolveGatewayStripeConfig(config = {}) {
  const secretKey = String(config.secretKey || config.gatewaySecretKey || config.gatewayConfig?.secretKey || '').trim();
  const webhookSecret = String(config.webhookSecret || config.gatewayWebhookSecret || config.gatewayConfig?.webhookSecret || '').trim();
  return { secretKey, webhookSecret };
}

function forwardStripeGatewayMethods(delegate, label) {
  return {
    async createIntent(input) {
      const gw = resolveGatewayStripeConfig(input.config);
      if (!gw.secretKey) throw adapterError(`${label} 转发网关缺少 secretKey`, 400);
      return delegate.createIntent({ ...input, config: gw });
    },
    async confirmWebhook(input) {
      const gw = resolveGatewayStripeConfig(input.config);
      return delegate.confirmWebhook({ ...input, config: gw });
    },
    async refund(input) {
      const gw = resolveGatewayStripeConfig(input.config);
      return delegate.refund({ ...input, config: gw });
    },
  };
}

module.exports = {
  adapterError,
  safeEqualHex,
  hmacSha256Hex,
  encodeForm,
  requestJson,
  resolveGatewayStripeConfig,
  forwardStripeGatewayMethods,
};
