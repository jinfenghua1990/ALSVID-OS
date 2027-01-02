'use strict';

const { adapterError, resolveGatewayStripeConfig, forwardStripeGatewayMethods } = require('./_http');
const { createStripeAdapter } = require('./stripe');

function createGooglePayAdapter({ fetchImpl } = {}) {
  const stripeGateway = createStripeAdapter({ paymentMethodTypes: ['card'], walletLabel: 'Google Pay', fetchImpl });
  const forwarded = forwardStripeGatewayMethods(stripeGateway, 'Google Pay');
  return {
    async verifyConfig(config = {}) {
      const merchantId = String(config.merchantId || '').trim();
      const gateway = String(config.gateway || '').trim();
      if (!merchantId) return { ok: false, reason: '缺少 Google Pay merchantId' };
      if (!gateway) return { ok: false, reason: '缺少 Google Pay gateway（例如 stripe）' };
      if (gateway.toLowerCase() !== 'stripe') {
        return { ok: false, reason: `当前 Google Pay 网关暂仅实现 stripe 转发（已配 ${gateway}）` };
      }
      const gw = resolveGatewayStripeConfig(config);
      if (!gw.secretKey || !gw.webhookSecret) {
        return { ok: false, reason: '商户配置已填写，但 Stripe 网关 secretKey / webhookSecret 尚未配置' };
      }
      return stripeGateway.verifyConfig(gw);
    },

    async createIntent(input) {
      const gateway = String(input.config?.gateway || '').trim().toLowerCase();
      if (gateway !== 'stripe') throw adapterError('Google Pay 当前仅支持经 Stripe 网关转发', 400);
      return forwarded.createIntent(input);
    },

    retrieveIntent: forwarded.retrieveIntent,
    confirmWebhook: forwarded.confirmWebhook,
    retrieveRefund: forwarded.retrieveRefund,
    refund: forwarded.refund,
  };
}

module.exports = { ...createGooglePayAdapter(), createGooglePayAdapter };
