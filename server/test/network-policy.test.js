'use strict';
// UNIT_TEST_NO_DATABASE
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createNetworkPolicy } = require('../network-policy');

test('LAN policy permits private IPv4, mDNS .local hostnames, and rejects untrusted origins', () => {
  const policy = createNetworkPolicy({
    port: 8089,
    bindHost: '0.0.0.0',
    lanOrigins: 'lan',
  });

  assert.equal(policy.allows('192.168.5.14:8089', '', 'GET'), true);
  assert.equal(policy.allows('192.168.5.14:8089', 'http://192.168.5.14:8089', 'POST'), true);
  assert.equal(policy.allows('GinodeMacBook-Air.local:8089', '', 'GET'), true);
  assert.equal(policy.allows('GinodeMacBook-Air.local:8089', 'http://ginodemacbook-air.local:8089', 'POST'), true);
  assert.equal(policy.allows('localhost:8089', '', 'GET'), true);
  assert.equal(policy.allows('evil.example.com:8089', '', 'GET'), false);
  assert.equal(policy.allows('192.168.5.14:8089', 'http://evil.example.com', 'POST'), false);
});
