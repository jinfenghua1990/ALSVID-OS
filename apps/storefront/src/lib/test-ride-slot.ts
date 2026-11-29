import type { PublicTestRideSlot } from './alsvid-api';

export function preferredTestRideSlot(slots: PublicTestRideSlot[], locationId: string, currentId = '') {
  if (currentId && slots.some((slot) => slot.id === currentId)) return currentId;
  if (locationId) return slots.find((slot) => slot.locationId === locationId)?.id || '';
  return slots[0]?.id || '';
}
