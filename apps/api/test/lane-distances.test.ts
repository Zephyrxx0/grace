import { DISTANCES } from '@grace/contracts';
import { describe, expect, it } from 'vitest';
import { laneDistancesFor } from '../src/repo/commands/lane-distances';

const t = (pointId: string, shelterId: string, quantity = 10) => ({ pointId, shelterId, sku: 'blanket', quantity });

describe('laneDistancesFor', () => {
  it('returns one row per distinct lane, matching the matrix', () => {
    const lanes = laneDistancesFor([t('point-north', 'shelter-a'), t('point-north', 'shelter-a', 5), t('point-south', 'shelter-b')], DISTANCES);
    expect(lanes).toEqual([
      { pointId: 'point-north', shelterId: 'shelter-a', distanceKm: 2 },
      { pointId: 'point-south', shelterId: 'shelter-b', distanceKm: 3 },
    ]);
  });

  it('omits a lane with no known distance instead of inventing 0', () => {
    const lanes = laneDistancesFor([t('point-north', 'shelter-z')], DISTANCES);
    expect(lanes).toEqual([]);
  });

  it('is empty for no transfers', () => {
    expect(laneDistancesFor([], DISTANCES)).toEqual([]);
  });
});
