'use strict';

const { adapterError, resolveGatewayStripeConfig, forwardStripeGatewayMethods } = require('./_http');
const { createStripeAdapter } = require('./stripe');

function isValidIban(raw) {
  const iban = String(raw || '').replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const code = ch.charCodeAt(0);
    const digits = code >= 65 && code <= 90 ? String(code - 55) : ch;
    for (const d of digits) remainder = (remainder * 10 + Number(d)) % 97;
  }
  return remainder === 1;
}

function isValidCreditorId(raw) {
  const id = String(raw || '').replace(/\s+/g, '').toUpperCase();
  return /^[A-Z]{2}\d{2}[A-Z0-9]{3}[A-Z0-9]{1,28}$/.test(id);
}

function createSepaAdapter({ fetchImpl } = {}) {
  const stripeSepa = createStripeAdapter({ paymentMethodTypes: ['sepa_debit'], walletLabel: 'SEPA', fetchImpl });
  const forwarded = forwardStripeGatewayMethods(stripeSepa, 'SEPA');
  return {
    async verifyConfig(config = {}) {
      if (!isValidCreditorId(config.creditorId)) return { ok: false, reason: 'SEPA creditorId 格式无效（应符合欧盟 Creditor ID 规范）' };
      if (!isValidIban(config.iban)) return { ok: false, reason: 'SEPA 收款账户 IBAN 校验未通过（MOD-97 失败）' };
      const gw = resolveGatewayStripeConfig(config);
      if (!gw.secretKey || !gw.webhookSecret) {
        return { ok: false, reason: 'Creditor ID 与 IBAN 格式校验通过；需同时关联 Stripe SEPA 网关凭据后才能发起直接借记' };
      }
      return stripeSepa.verifyConfig(gw);
    },

    async createIntent(input) {
      if (!isValidCreditorId(input.config?.creditorId) || !isValidIban(input.config?.iban)) {
        throw adapterError('SEPA creditorId 或 IBAN 无效', 400);
      }
      if (input.currency !== 'EUR') throw adapterError('SEPA 直接借记仅支持 EUR 结算', 400);
      return forwarded.createIntent(input);
    },

    retrieveIntent: forwarded.retrieveIntent,
    confirmWebhook: forwarded.confirmWebhook,
    retrieveRefund: forwarded.retrieveRefund,
    refund: forwarded.refund,
  };
}

module.exports = { ...createSepaAdapter(), createSepaAdapter, isValidIban, isValidCreditorId };
