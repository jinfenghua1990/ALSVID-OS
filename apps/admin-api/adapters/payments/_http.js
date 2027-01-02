'use strict';

const crypto = require('node:crypto');
const { adapterError, requestJson } = require('../_http');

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

function resolveGatewayStripeConfig(config = {}) {
  const secretKey = String(config.secretKey || config.gatewaySecretKey || config.gatewayConfig?.secretKey || '').trim();
  const webhookSecret = String(config.webhookSecret || config.gatewayWebhookSecret || config.gatewayConfig?.webhookSecret || '').trim();
  return { secretKey, webhookSecret };
}

function forwardStripeGatewayMethods(delegate, label) {
  return {
    async createIntent(input) {
      const gw = resolveGatewayStripeConfig(input.config);
      if (!gw.secretKey) throw adapterError('支付暂不可用，请稍后重试', 503);
      return delegate.createIntent({ ...input, config: gw });
    },
    async retrieveIntent(input) {
      const gw = resolveGatewayStripeConfig(input.config);
      if (!gw.secretKey) throw adapterError('支付暂不可用，请稍后重试', 503);
      return delegate.retrieveIntent({ ...input, config: gw });
    },
    async confirmWebhook(input) {
      const gw = resolveGatewayStripeConfig(input.config);
      return delegate.confirmWebhook({ ...input, config: gw });
    },
    async retrieveRefund(input) {
      const gw = resolveGatewayStripeConfig(input.config);
      return delegate.retrieveRefund({ ...input, config: gw });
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
