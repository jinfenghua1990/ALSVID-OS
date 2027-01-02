'use strict';

const { adapterError, requestJson } = require('./_http');

function baseUrl(config = {}) {
  return String(config.environment || '').toLowerCase() === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

function toAmountMinor(valueStr) {
  if (typeof valueStr !== 'string' || !/^\d{1,9}(?:\.\d{1,2})?$/.test(valueStr.trim())) return null;
  const [whole, frac = ''] = valueStr.trim().split('.');
  return Number(whole) * 100 + Number((frac + '00').slice(0, 2));
}

async function getAccessToken(config = {}, fetchImpl) {
  const clientId = String(config.clientId || '').trim();
  const clientSecret = String(config.clientSecret || '').trim();
  if (!clientId || !clientSecret) throw adapterError('支付暂不可用，请稍后重试', 503);
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await requestJson(`${baseUrl(config)}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  }, fetchImpl);
  if (!res.ok || !res.data?.access_token) {
    throw adapterError(`PayPal 鉴权失败：HTTP ${res.status}`, 502);
  }
  return res.data.access_token;
}

function createPayPalAdapter({ fetchImpl } = {}) {
  return {
    async verifyConfig(config = {}) {
      try {
        await getAccessToken(config, fetchImpl);
        return { ok: true, reason: `PayPal (${String(config.environment || 'sandbox')}) OAuth 连通性验证通过` };
      } catch (error) {
        return { ok: false, reason: error.message || 'PayPal 连通性验证失败' };
      }
    },

    async createIntent({ orderId, amountMinor, currency, config = {}, idempotencyKey }) {
      const token = await getAccessToken(config, fetchImpl);
      const value = (Number(amountMinor) / 100).toFixed(2);
      const res = await requestJson(`${baseUrl(config)}/v2/checkout/orders`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...(idempotencyKey ? { 'PayPal-Request-Id': String(idempotencyKey) } : {}),
        },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [{
            reference_id: orderId,
            custom_id: orderId,
            amount: { currency_code: currency, value },
          }],
        }),
      }, fetchImpl);
      if (!res.ok || !res.data?.id) {
        throw adapterError(`PayPal 创建订单失败：HTTP ${res.status}`, 502);
      }
      const approveLink = Array.isArray(res.data.links)
        ? (res.data.links.find(l => l.rel === 'approve' || l.rel === 'payer-action')?.href || null)
        : null;
      return {
        providerIntentId: res.data.id,
        clientSecret: approveLink,
        approveUrl: approveLink,
        status: res.data.status || 'CREATED',
      };
    },

    async confirmWebhook({ payload, headers = {}, config = {} }) {
      const webhookId = String(config.webhookId || '').trim();
      if (!webhookId) throw adapterError('缺少 PayPal webhookId，无法验证回调签名', 400);
      const transmissionId = headers['paypal-transmission-id'] || headers['Paypal-Transmission-Id'] || '';
      const transmissionTime = headers['paypal-transmission-time'] || headers['Paypal-Transmission-Time'] || '';
      const certUrl = headers['paypal-cert-url'] || headers['Paypal-Cert-Url'] || '';
      const authAlgo = headers['paypal-auth-algo'] || headers['Paypal-Auth-Algo'] || '';
      const transmissionSig = headers['paypal-transmission-sig'] || headers['Paypal-Transmission-Sig'] || '';
      if (!transmissionId || !transmissionTime || !certUrl || !authAlgo || !transmissionSig) {
        throw adapterError('缺少 PayPal 回调签名头', 400);
      }
      const token = await getAccessToken(config, fetchImpl);
      const verifyRes = await requestJson(`${baseUrl(config)}/v1/notifications/verify-webhook-signature`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          auth_algo: authAlgo,
          cert_url: certUrl,
          transmission_id: transmissionId,
          transmission_sig: transmissionSig,
          transmission_time: transmissionTime,
          webhook_id: webhookId,
          webhook_event: payload,
        }),
      }, fetchImpl);
      if (!verifyRes.ok || verifyRes.data?.verification_status !== 'SUCCESS') {
        throw adapterError('PayPal 回调签名验证未通过', 400);
      }

      const eventType = String(payload?.event_type || '').trim();
      const resource = payload?.resource || {};
      const orderIdFromCapture = resource.supplementary_data?.related_ids?.order_id;
      const providerIntentId = String(orderIdFromCapture || resource.id || '').trim() || null;
      const currency = String(resource.amount?.currency_code || '').trim().toUpperCase() || null;
      const amountMinor = toAmountMinor(resource.amount?.value);
      const status = eventType === 'PAYMENT.CAPTURE.COMPLETED'
        ? 'succeeded'
        : eventType === 'PAYMENT.CAPTURE.DENIED' || eventType === 'PAYMENT.CAPTURE.DECLINED'
          ? 'failed'
          : 'ignored';

      return {
        eventId: String(payload?.id || '').trim(),
        eventType,
        providerIntentId,
        captureId: eventType === 'PAYMENT.CAPTURE.COMPLETED' ? String(resource.id || '').trim() || null : null,
        status,
        amountMinor,
        currency,
      };
    },

    async retrieveRefund({ providerRefundId, captureId, amountMinor, currency, config = {} }) {
      const token = await getAccessToken(config, fetchImpl);
      const res = await requestJson(baseUrl(config) + '/v2/payments/refunds/' + encodeURIComponent(providerRefundId), {
        method: 'GET', headers: { Authorization: 'Bearer ' + token },
      }, fetchImpl);
      if (!res.ok) throw adapterError('PayPal 退款查询失败', 502);
      const refund = res.data;
      const capture = refund?.links?.find(link => link.rel === 'up')?.href;
      const expected = baseUrl(config) + '/v2/payments/captures/' + encodeURIComponent(captureId);
      if (!captureId || refund?.id !== providerRefundId ||
          (capture !== expected && capture !== expected.replace('://api-m.', '://api.')) ||
          toAmountMinor(refund.amount?.value) !== amountMinor || refund.amount?.currency_code !== currency) {
        throw adapterError('PayPal 退款资料与原支付不匹配', 409);
      }
      return { refundId: refund.id, status: refund.status };
    },

    async refund({ providerIntentId, captureId, amountMinor, currency, reason, config = {}, idempotencyKey }) {
      const token = await getAccessToken(config, fetchImpl);
      let targetCaptureId = String(captureId || '').trim();
      if (!targetCaptureId && providerIntentId) {
        const orderRes = await requestJson(`${baseUrl(config)}/v2/checkout/orders/${encodeURIComponent(providerIntentId)}`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
        }, fetchImpl);
        targetCaptureId = orderRes.data?.purchase_units?.[0]?.payments?.captures?.[0]?.id || '';
      }
      if (!targetCaptureId) throw adapterError('未找到已捕获的 PayPal 收款单，无法发起线上退款', 409);
      const body = amountMinor && currency
        ? { amount: { value: (Number(amountMinor) / 100).toFixed(2), currency_code: currency }, ...(reason ? { note_to_payer: String(reason).slice(0, 255) } : {}) }
        : {};
      const res = await requestJson(`${baseUrl(config)}/v2/payments/captures/${encodeURIComponent(targetCaptureId)}/refund`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...(idempotencyKey ? { 'PayPal-Request-Id': String(idempotencyKey) } : {}),
        },
        body: JSON.stringify(body),
      }, fetchImpl);
      if (!res.ok || !res.data?.id) {
        throw adapterError(`PayPal 退款失败：HTTP ${res.status}`, 502);
      }
      return { refundId: res.data.id, status: res.data.status || 'PENDING', captureId: targetCaptureId };
    },
  };
}

module.exports = { ...createPayPalAdapter(), createPayPalAdapter, toAmountMinor };
