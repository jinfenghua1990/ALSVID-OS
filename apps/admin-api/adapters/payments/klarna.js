'use strict';

const { adapterError, safeEqualHex, hmacSha256Hex, requestJson } = require('./_http');

function klarnaBaseUrl(config = {}) {
  const region = String(config.region || 'eu').trim().toLowerCase();
  const sandbox = config.sandbox === true || String(config.environment || '').toLowerCase() === 'sandbox';
  const hostMap = {
    eu: sandbox ? 'https://api.playground.klarna.com' : 'https://api.klarna.com',
    na: sandbox ? 'https://api-na.playground.klarna.com' : 'https://api-na.klarna.com',
    oc: sandbox ? 'https://api-oc.playground.klarna.com' : 'https://api-oc.klarna.com',
  };
  const url = hostMap[region];
  if (!url) throw adapterError('Klarna region 仅支持 eu / na / oc', 400);
  return url;
}

function basicAuth(config = {}) {
  const username = String(config.username || '').trim();
  const password = String(config.password || '').trim();
  if (!username || !password) throw adapterError('支付暂不可用，请稍后重试', 503);
  return `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
}

function createKlarnaAdapter({ fetchImpl } = {}) {
  return {
    async verifyConfig(config = {}) {
      let base;
      try {
        base = klarnaBaseUrl(config);
        const auth = basicAuth(config);
        const res = await requestJson(`${base}/payments/v1/sessions/00000000-0000-0000-0000-000000000000`, {
          method: 'GET',
          headers: { Authorization: auth },
        }, fetchImpl);
        if (res.status === 401 || res.status === 403) {
          return { ok: false, status: res.status, reason: `Klarna 鉴权失败（HTTP ${res.status}）` };
        }
        return { ok: res.ok || res.status === 404 || res.status === 400, status: res.status, reason: `Klarna (${base}) 连通性验证通过` };
      } catch (error) {
        return { ok: false, reason: error.message || 'Klarna 连通性验证失败' };
      }
    },

    async createIntent({ orderId, amountMinor, currency, config = {} }) {
      const base = klarnaBaseUrl(config);
      const auth = basicAuth(config);
      const country = String(config.purchaseCountry || 'DE').trim().toUpperCase();
      const res = await requestJson(`${base}/payments/v1/sessions`, {
        method: 'POST',
        headers: {
          Authorization: auth,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          purchase_country: country,
          purchase_currency: currency,
          locale: String(config.locale || 'de-DE'),
          order_amount: amountMinor,
          order_tax_amount: 0,
          merchant_reference1: orderId,
          order_lines: [{
            name: `ALSVID Order ${orderId.slice(0, 8)}`,
            quantity: 1,
            unit_price: amountMinor,
            total_amount: amountMinor,
          }],
        }),
      }, fetchImpl);
      if (!res.ok || !res.data?.session_id) {
        throw adapterError(`Klarna 创建会话失败：HTTP ${res.status}`, 502);
      }
      return {
        providerIntentId: res.data.session_id,
        clientSecret: res.data.client_token || null,
        status: 'pending',
      };
    },

    async retrieveIntent({ providerIntentId, config = {} }) {
      const base = klarnaBaseUrl(config);
      const res = await requestJson(`${base}/payments/v1/sessions/${encodeURIComponent(providerIntentId)}`, {
        method: 'GET', headers: { Authorization: basicAuth(config) },
      }, fetchImpl);
      if (!res.ok || !res.data?.session_id) throw adapterError(`Klarna 恢复支付失败：HTTP ${res.status}`, 502);
      return { providerIntentId: res.data.session_id, clientSecret: res.data.client_token || null, status: 'pending' };
    },

    async confirmWebhook({ payload, rawBody, headers = {}, config = {} }) {
      const secret = String(config.webhookSecret || config.password || '').trim();
      if (!secret) throw adapterError('缺少 Klarna 回调签名密钥', 400);
      const sig = String(headers['klarna-signature'] || headers['x-klarna-signature'] || '').trim();
      const rawText = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : typeof rawBody === 'string' ? rawBody : '';
      if (!sig || !rawText) throw adapterError('缺少 Klarna 回调签名或报文', 400);
      const expected = hmacSha256Hex(secret, rawText);
      if (!safeEqualHex(sig.replace(/^sha256=/i, ''), expected)) {
        throw adapterError('Klarna 回调签名验证失败', 400);
      }
      const eventType = String(payload?.event_type || payload?.event || '').trim();
      const statusRaw = String(payload?.status || '').toLowerCase();
      const status = (eventType === 'ORDER_CAPTURED' || statusRaw === 'captured' || statusRaw === 'succeeded')
        ? 'succeeded'
        : (statusRaw === 'failed' || statusRaw === 'cancelled')
          ? 'failed'
          : 'ignored';
      return {
        eventId: String(payload?.event_id || payload?.id || '').trim(),
        eventType: eventType || 'klarna.event',
        providerIntentId: String(payload?.session_id || payload?.order_id || '').trim() || null,
        status,
        amountMinor: Number.isSafeInteger(Number(payload?.amount_minor)) ? Number(payload.amount_minor) : null,
        currency: String(payload?.currency || '').trim().toUpperCase() || null,
      };
    },

    async refund({ providerIntentId, amountMinor, reason, config = {}, idempotencyKey }) {
      const base = klarnaBaseUrl(config);
      const auth = basicAuth(config);
      if (!providerIntentId) throw adapterError('缺少 Klarna order_id', 400);
      const res = await requestJson(`${base}/ordermanagement/v1/orders/${encodeURIComponent(providerIntentId)}/refunds`, {
        method: 'POST',
        headers: {
          Authorization: auth,
          'Content-Type': 'application/json',
          ...(idempotencyKey ? { 'Klarna-Idempotency-Key': String(idempotencyKey) } : {}),
        },
        body: JSON.stringify({
          refunded_amount: amountMinor,
          description: String(reason || 'Customer refund').slice(0, 255),
        }),
      }, fetchImpl);
      if (!res.ok) {
        throw adapterError(`Klarna 退款失败：HTTP ${res.status}`, 502);
      }
      return { refundId: res.data?.refund_id || idempotencyKey || providerIntentId, status: 'succeeded' };
    },
  };
}

module.exports = { ...createKlarnaAdapter(), createKlarnaAdapter };
