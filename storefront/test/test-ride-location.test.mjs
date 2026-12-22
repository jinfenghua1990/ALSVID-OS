import test from 'node:test';
import assert from 'node:assert/strict';
import { preferredTestRideSlot } from '../src/lib/test-ride-slot.ts';

const slots = [
  { id: 'slot-a', locationId: 'location-a' },
  { id: 'slot-b', locationId: 'location-b' },
];

test('dealer location opens test ride with a slot at that location selected', () => {
  assert.equal(preferredTestRideSlot(slots, 'location-b'), 'slot-b');
});

test('test ride keeps a still available user selection after refreshing slots', () => {
  assert.equal(preferredTestRideSlot(slots, 'location-a', 'slot-b'), 'slot-b');
});

test('test ride does not silently select a different location when the requested one has no slots', () => {
  assert.equal(preferredTestRideSlot(slots, 'location-missing'), '');
  assert.equal(preferredTestRideSlot([], 'location-a'), '');
});
