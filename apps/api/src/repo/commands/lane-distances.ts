import type { LaneDistance, Transfer } from '@grace/contracts';

type Distances = Record<string, Record<string, number>>;

/**
 * One row per distinct (point, shelter) lane used by the transfers, taken from the exact distance
 * matrix the allocator was given. A lane with no known distance is omitted; it is never reported as 0.
 */
export function laneDistancesFor(transfers: readonly Transfer[], distances: Distances): LaneDistance[] {
  const seen = new Set<string>();
  const lanes: LaneDistance[] = [];
  for (const t of transfers) {
    const key = `${t.pointId}|${t.shelterId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const distanceKm = distances[t.pointId]?.[t.shelterId];
    if (distanceKm !== undefined) lanes.push({ pointId: t.pointId, shelterId: t.shelterId, distanceKm });
  }
  return lanes;
}
