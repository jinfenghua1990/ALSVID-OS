'use strict';

const { resolveGatewayStripeConfig, forwardStripeGatewayMethods } = require('./_http');
const { createStripeAdapter } = require('./stripe');

function createApplePayAdapter({ fetchImpl } = {}) {
  const stripeGateway = createStripeAdapter({ paymentMethodTypes: ['card'], walletLabel: 'Apple Pay', fetchImpl });
  return {
    async verifyConfig(config = {}) {
      const merchantId = String(config.merchantId || '').trim();
      const cert = String(config.paymentProcessingCertificate || '').trim();
      if (!merchantId) return { ok: false, reason: '缺少 Apple merchantId' };
      if (!cert) return { ok: false, reason: '缺少 Apple Pay paymentProcessingCertificate' };
      const gw = resolveGatewayStripeConfig(config);
      if (!gw.secretKey || !gw.webhookSecret) {
        return { ok: false, reason: '商户号与证书已填写，但转发网关（Stripe secretKey / webhookSecret）尚未配置' };
      }
      return stripeGateway.verifyConfig(gw);
    },
    ...forwardStripeGatewayMethods(stripeGateway, 'Apple Pay'),
  };
}

module.exports = { ...createApplePayAdapter(), createApplePayAdapter };
