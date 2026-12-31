import { test } from 'node:test';
import assert from 'node:assert/strict';
import { num, compactCny, fullCny, cnyWan, moneySymbol, daySlice, dayLocale, daysTo, todayIso, todayLocal } from '../src/format.js';

test('format helpers preserve per-page semantics', () => {
  assert.equal(num('12'), 12);
  assert.equal(num(null), 0);
  assert.equal(compactCny(135726.5), '¥13.6万');
  assert.equal(compactCny(123456789), '¥1.23亿');
  assert.equal(compactCny(999), '¥999');
  assert.equal(fullCny(1234.5), '¥1,234.50');
  assert.equal(cnyWan(135726.5), '¥13.6万');
  assert.equal(cnyWan(1234.5), '¥1,234.50');
  assert.equal(moneySymbol(1234.5, 'EUR'), '€1,234.50');
  assert.equal(moneySymbol(1234.5, 'GBP'), '1,234.50');
  assert.equal(daySlice('')('2026-12-31T10:00:00'), '2026-12-31');
  assert.equal(daySlice('')(''), '');
  assert.equal(daySlice('—')(null), '—');
  assert.equal(dayLocale(''), '—');
  assert.equal(daysTo(''), null);
  assert.equal(daysTo('not-a-date'), null);
  assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/);
  assert.match(todayLocal(), /^\d{4}-\d{2}-\d{2}$/);
});
