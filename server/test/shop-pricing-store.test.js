'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeConfig, createShopPricingStore } = require('../shop-pricing');

test('shopPricing validates fx, coupons and newcomer config cleanly', () => {
  const clean = normalizeConfig({
    fx: '7.85',
    calculator: { retail: '2499.00', wholesale: '1699', cost: '1100', discount: '85' },
    coupons: [{ id: 'c1', name: '早鸟券', type: 'amount', value: '100', threshold: '1500', start: '2026-01-01', end: '2026-12-31', enabled: true }],
    newcomer: { enabled: true, discountAmount: '50', couponId: 'c1', validDays: '30' },
  });
  assert.equal(clean.coupons.length, 1);
  assert.equal(clean.newcomer.couponId, 'c1');

  assert.throws(() => normalizeConfig({ fx: '0' }), /必须大于 0/);
  assert.throws(() => normalizeConfig({ coupons: [{ name: '坏券', type: 'percent', value: '12' }] }), /0-9\.9/);
  assert.throws(() => normalizeConfig({ coupons: [{ name: '时间倒挂', type: 'amount', value: '50', start: '2026-05-10', end: '2026-05-01' }] }), /不能晚于结束日期/);
});

test('createShopPricingStore handles missing schema gracefully and filters publicBenefits', async () => {
  const storeMissing = createShopPricingStore({
    async query() { throw Object.assign(new Error('missing'), { code: '42P01' }); },
  });
  const missingRes = await storeMissing.get();
  assert.equal(missingRes.schemaReady, false);

  let savedRow = null;
  const mockPool = {
    async query(sql) {
      if (sql.includes('FROM shop_pricing_settings')) {
        return { rows: savedRow ? [savedRow] : [] };
      }
      return { rows: [] };
    },
    async connect() {
      return {
        async query(sql, params) {
          if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] };
          if (sql.includes('FOR UPDATE')) return { rows: savedRow ? [savedRow] : [] };
          if (sql.includes('INSERT INTO shop_pricing_settings')) {
            savedRow = { config: JSON.parse(params[0]), revision: (savedRow?.revision || 0) + 1, updatedBy: params[2], updatedAt: '2026-11-29T00:00:00Z' };
            return { rows: [savedRow] };
          }
          return { rows: [] };
        },
        release() {},
      };
    },
  };
  const store = createShopPricingStore(mockPool);
  await store.save({
    revision: 0,
    config: {
      fx: '7.80',
      calculator: { cost: '999', retail: '2499', wholesale: '1600', discount: '90' },
      coupons: [
        { id: 'c-active', name: '有效券', type: 'amount', value: '100', enabled: true, start: '2026-01-01', end: '2026-12-31' },
        { id: 'c-expired', name: '过期券', type: 'amount', value: '200', enabled: true, start: '2025-01-01', end: '2025-12-31' },
        { id: 'c-disabled', name: '停用券', type: 'amount', value: '300', enabled: false },
      ],
      newcomer: { enabled: true, discountAmount: '50', couponId: 'c-active', validDays: '30' },
    },
  });

  await assert.rejects(() => store.save({ revision: 0, config: { fx: '7.9' } }), /已被其他账号更新/);

  const benefits = await store.publicBenefits('2026-11-29');
  assert.equal(benefits.coupons.length, 1);
  assert.equal(benefits.coupons[0].id, 'c-active');
  assert.equal(benefits.newcomer.discountAmount, '50');
  assert.equal(benefits.fx, undefined);
  assert.equal(benefits.calculator, undefined);
});
