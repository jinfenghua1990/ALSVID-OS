'use strict';

const stripe = require('./stripe');
const paypal = require('./paypal');
const applePay = require('./apple-pay');
const googlePay = require('./google-pay');
const klarna = require('./klarna');
const sepa = require('./sepa');

function registerPaymentAdapters(register) {
  register('stripe', stripe);
  register('paypal', paypal);
  register('apple_pay', applePay);
  register('google_pay', googlePay);
  register('klarna', klarna);
  register('sepa', sepa);
}

module.exports = {
  stripe,
  paypal,
  applePay,
  googlePay,
  klarna,
  sepa,
  registerPaymentAdapters,
};
