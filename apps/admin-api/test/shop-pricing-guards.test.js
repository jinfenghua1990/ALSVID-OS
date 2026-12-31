'use strict';
// UNIT_TEST_NO_DATABASE
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeConfig } = require('../shop-pricing');

test('coupon config rejects impossible dates, duplicate ids and over-threshold amount', () => {
  assert.throws(() => normalizeConfig({ coupons: [{ id: 'a', name: 'x', type: 'amount', value: '10', threshold: '100', start: '2026-02-30', end: '' }] }), /日期无效/);
  assert.throws(() => normalizeConfig({ coupons: [
    { id: 'a', name: 'x', type: 'amount', value: '10', threshold: '100' },
    { id: 'a', name: 'y', type: 'amount', value: '5', threshold: '50' },
  ] }), /编号重复/);
  assert.throws(() => normalizeConfig({ coupons: [{ id: 'a', name: 'x', type: 'amount', value: '200', threshold: '100' }] }), /不能大于使用门槛/);
  assert.throws(() => normalizeConfig({ coupons: [], newcomer: { validDays: '0' } }), /1–365/);
  const ok = normalizeConfig({ coupons: [{ id: 'a', name: 'x', type: 'amount', value: '10', threshold: '100', start: '2026-02-28', end: '2026-03-01' }] });
  assert.equal(ok.coupons[0].id, 'a');
});
