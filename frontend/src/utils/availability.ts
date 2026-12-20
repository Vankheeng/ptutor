import type { Availability } from '../types/api';

export function findOverlappingAvailabilityPair(slots: Availability[]): [number, number] | null {
  for (let first = 0; first < slots.length; first += 1) {
    const left = slots[first];
    if (!left.dayOfWeek || !left.startTime || !left.endTime || left.endTime <= left.startTime) continue;

    for (let second = first + 1; second < slots.length; second += 1) {
      const right = slots[second];
      if (
        right.dayOfWeek === left.dayOfWeek &&
        right.startTime &&
        right.endTime &&
        right.endTime > right.startTime &&
        left.startTime < right.endTime &&
        left.endTime > right.startTime
      ) {
        return [first, second];
      }
    }
  }
  return null;
}
