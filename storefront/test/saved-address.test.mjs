import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultShippingAddress, deliveryFromSavedAddress } from '../src/lib/saved-address.mjs';

const addresses = [
  { id: 'bill', recipientName: 'Billing', phone: '1', countryCode: 'DE', postalCode: '', region: '', city: 'Berlin', addressLine1: 'Office', addressLine2: '', addressType: 'billing', isDefault: true },
  { id: 'ship', recipientName: 'Rider', phone: '2', countryCode: 'DE', postalCode: '10115', region: 'Berlin', city: 'Berlin', addressLine1: 'Street 1', addressLine2: 'Floor 2', addressType: 'shipping', isDefault: true },
  { id: 'both', recipientName: 'Other', phone: '', countryCode: 'NL', postalCode: '', region: '', city: 'Utrecht', addressLine1: 'Canal 1', addressLine2: '', addressType: 'both', isDefault: false },
];

test('default checkout address must be a default shipping-capable address', () => {
  assert.equal(defaultShippingAddress(addresses)?.id, 'ship');
  assert.equal(defaultShippingAddress([addresses[0]]), null);
  assert.equal(defaultShippingAddress([]), null);
});

test('saved shipping address maps to the existing delivery fields', () => {
  assert.deepEqual(deliveryFromSavedAddress(addresses[1]), {
    name: 'Rider', phone: '2', country: 'DE', city: 'Berlin', postalCode: '10115', address: 'Street 1, Floor 2, Berlin',
  });
});
