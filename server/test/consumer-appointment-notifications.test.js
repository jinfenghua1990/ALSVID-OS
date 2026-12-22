const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('appointment notification migration covers claim and staff status changes without notifying customer cancellation', () => {
  const sql = fs.readFileSync(path.join(__dirname, '../migrations/198_consumer_appointment_notifications.sql'), 'utf8');
  assert.match(sql, /'store_appointment_submitted','store_appointment_claimed','store_appointment_status'/);
  assert.match(sql, /AFTER INSERT OR UPDATE OF owner_user_uuid,status ON alsvid_v2\.store_appointments/);
  assert.match(sql, /OLD\.status IS DISTINCT FROM NEW\.status/);
  assert.match(sql, /NEW\.note IS DISTINCT FROM '客户取消'/);
});

test('appointment notification UI uses localized labels and the test-ride account page', () => {
  const ui = fs.readFileSync(path.join(__dirname, '../../storefront/src/components/account/notifications.tsx'), 'utf8');
  assert.match(ui, /store_appointment_submitted:/);
  assert.match(ui, /store_appointment_claimed:/);
  assert.match(ui, /store_appointment_status:/);
  for (const status of ['confirmed', 'cancelled', 'completed']) assert.equal((ui.match(new RegExp(`${status}:`, 'g')) || []).length, 3);
  assert.match(ui, /eventType\.startsWith\('store_appointment_'\) \? 'test-rides'/);
});
