'use strict';

const { adapterError, safeEqualHex, hmacSha256Hex, encodeForm, requestJson } = require('./_http');

const STRIPE_API = 'https://api.stripe.com';
const SUPPORTED_CURRENCIES = new Set(['EUR', 'CNY']);

function parseStripeSignature(headerValue) {
  const parts = String(headerValue || '').split(',').map(s => s.trim()).filter(Boolean);
  let timestamp = '';
  const signatures = [];
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key === 't' && /^\d+$/.test(val)) timestamp = val;
    else if (key === 'v1' && val) signatures.push(val);
  }
  return { timestamp, signatures };
}

function verifyStripeWebhook({ payload, rawBody, headers = {}, config = {}, nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300 }) {
  const secret = String(config.webhookSecret || '').trim();
  if (!secret) throw adapterError('未配置 Stripe webhookSecret', 400);
  const sigHeader = headers['stripe-signature'] || headers['Stripe-Signature'] || '';
  const { timestamp, signatures } = parseStripeSignature(sigHeader);
  if (!timestamp || !signatures.length) throw adapterError('缺少 Stripe-Signature 请求头', 400);
  if (Math.abs(nowSec - Number(timestamp)) > toleranceSec) throw adapterError('Stripe 回调时间戳已过期', 400);

  const rawText = Buffer.isBuffer(rawBody)
    ? rawBody.toString('utf8')
    : typeof rawBody === 'string'
      ? rawBody
      : '';
  if (!rawText) throw adapterError('缺少 Stripe 回调原始报文，无法完成验签', 400);

  const expected = hmacSha256Hex(secret, `${timestamp}.${rawText}`);
  if (!signatures.some(sig => safeEqualHex(sig, expected))) {
    throw adapterError('Stripe 回调签名验证失败', 400);
  }

  let event = payload;
  if (!event || typeof event !== 'object') {
    try { event = JSON.parse(rawText); } catch { throw adapterError('Stripe 回调 JSON 格式无效', 400); }
  }
  const eventId = String(event.id || '').trim();
  const eventType = String(event.type || '').trim();
  const obj = event.data?.object || {};
  const providerIntentId = String(obj.id || '').trim();
  const currency = String(obj.currency || '').trim().toUpperCase();
  const rawAmount = obj.amount_received > 0 ? obj.amount_received : obj.amount;
  const amountMinor = Number(rawAmount);

  let status = 'ignored';
  if (eventType === 'payment_intent.succeeded') status = 'succeeded';
  else if (eventType === 'payment_intent.payment_failed' || eventType === 'payment_intent.canceled') status = 'failed';

  return {
    eventId,
    eventType,
    providerIntentId: providerIntentId || null,
    status,
    amountMinor: Number.isSafeInteger(amountMinor) ? amountMinor : null,
    currency: currency || null,
  };
}

function createStripeAdapter({ paymentMethodTypes = ['card'], walletLabel = '', fetchImpl } = {}) {
  const label = walletLabel || 'Stripe';
  return {
    async verifyConfig(config = {}) {
      const secretKey = String(config.secretKey || '').trim();
      const webhookSecret = String(config.webhookSecret || '').trim();
      if (!secretKey) return { ok: false, reason: '缺少 Stripe secretKey' };
      if (!webhookSecret) return { ok: false, reason: '缺少 Stripe webhookSecret（回调验签必填）' };
      const res = await requestJson(`${STRIPE_API}/v1/balance`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${secretKey}` },
      }, fetchImpl);
      if (!res.ok) {
        return { ok: false, status: res.status, reason: `${label} 鉴权失败（HTTP ${res.status}）` };
      }
      return { ok: true, status: res.status, reason: `${label} API 连通性验证通过` };
    },

    async createIntent({ orderId, amountMinor, currency, metadata = {}, config = {}, idempotencyKey }) {
      const secretKey = String(config.secretKey || '').trim();
      if (!secretKey) throw adapterError('支付暂不可用，请稍后重试', 503);
      if (!SUPPORTED_CURRENCIES.has(currency)) throw adapterError(`不支持的结算币种：${currency}`, 400);

      const fields = {
        amount: amountMinor,
        currency: currency.toLowerCase(),
        'metadata[orderId]': orderId,
        'metadata[quoteId]': metadata.quoteId || '',
      };
      if (walletLabel) fields['metadata[wallet]'] = walletLabel;
      paymentMethodTypes.forEach((method, idx) => { fields[`payment_method_types[${idx}]`] = method; });

      const res = await requestJson(`${STRIPE_API}/v1/payment_intents`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          ...(idempotencyKey ? { 'Idempotency-Key': String(idempotencyKey) } : {}),
        },
        body: encodeForm(fields),
      }, fetchImpl);
      if (!res.ok || !res.data?.id) {
        throw adapterError(`${label} 创建支付失败：HTTP ${res.status}`, 502);
      }
      return {
        providerIntentId: res.data.id,
        clientSecret: res.data.client_secret || null,
        status: res.data.status || 'requires_payment_method',
      };
    },

    // 重放恢复：首次响应丢失时按 providerIntentId 取回 client_secret，客户才能继续付款。
    async retrieveIntent({ providerIntentId, config = {} }) {
      const secretKey = String(config.secretKey || '').trim();
      if (!secretKey) throw adapterError('支付暂不可用，请稍后重试', 503);
      const res = await requestJson(`${STRIPE_API}/v1/payment_intents/${encodeURIComponent(providerIntentId)}`, {
        method: 'GET', headers: { Authorization: `Bearer ${secretKey}` },
      }, fetchImpl);
      if (!res.ok || !res.data?.id) throw adapterError(`${label} 恢复支付失败：HTTP ${res.status}`, 502);
      return { providerIntentId: res.data.id, clientSecret: res.data.client_secret || null, status: res.data.status || null };
    },

    async confirmWebhook(ctx) {
      return verifyStripeWebhook(ctx);
    },

    async retrieveRefund({ providerRefundId, providerIntentId, amountMinor, currency, config = {} }) {
      const secretKey = String(config.secretKey || '').trim();
      if (!secretKey) throw adapterError('支付暂不可用，请稍后重试', 503);
      const res = await requestJson(STRIPE_API + '/v1/refunds/' + encodeURIComponent(providerRefundId), {
        method: 'GET', headers: { Authorization: 'Bearer ' + secretKey },
      }, fetchImpl);
      if (!res.ok) throw adapterError('Stripe 退款查询失败', 502);
      const refund = res.data;
      if (!providerIntentId || refund?.id !== providerRefundId || refund.payment_intent !== providerIntentId ||
          refund.amount !== amountMinor || refund.currency?.toUpperCase() !== currency) {
        throw adapterError('Stripe 退款资料与原支付不匹配', 409);
      }
      return { refundId: refund.id, status: refund.status };
    },

    async refund({ providerIntentId, amountMinor, reason, config = {}, idempotencyKey }) {
      const secretKey = String(config.secretKey || '').trim();
      if (!secretKey) throw adapterError('支付暂不可用，请稍后重试', 503);
      if (!providerIntentId) throw adapterError('缺少 Stripe PaymentIntent ID', 400);
      const res = await requestJson(`${STRIPE_API}/v1/refunds`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          ...(idempotencyKey ? { 'Idempotency-Key': String(idempotencyKey) } : {}),
        },
        body: encodeForm({
          payment_intent: providerIntentId,
          ...(amountMinor ? { amount: amountMinor } : {}),
          reason: 'requested_by_customer',
          ...(reason ? { 'metadata[reason]': String(reason).slice(0, 400) } : {}),
        }),
      }, fetchImpl);
      if (!res.ok || !res.data?.id) {
        throw adapterError(`${label} 发起退款失败：HTTP ${res.status}`, 502);
      }
      return { refundId: res.data.id, status: res.data.status || 'pending' };
    },
  };
}

module.exports = {
  ...createStripeAdapter(),
  createStripeAdapter,
  parseStripeSignature,
  verifyStripeWebhook,
};
