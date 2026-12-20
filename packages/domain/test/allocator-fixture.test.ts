import { describe, expect, it } from 'vitest';
import { proposeAllocation } from '../src';
import { fixtureInput } from './allocator-fixtures';

const t = (pointId: string, shelterId: string, sku: string, quantity: number) => ({ pointId, shelterId, sku, quantity });

describe('fixture allocation', () => {
  const p = proposeAllocation(fixtureInput());

  it('produces the documented transfers and bundles', () => {
    expect(p.skus).toEqual(['blanket', 'jacket']);
    expect(p.transfers).toEqual([
      t('point-north', 'shelter-a', 'blanket', 40),
      t('point-south', 'shelter-b', 'blanket', 40),
      t('point-north', 'shelter-c', 'blanket', 40),
      t('point-north', 'shelter-a', 'jacket', 15),
      t('point-south', 'shelter-b', 'jacket', 12),
      t('point-north', 'shelter-b', 'jacket', 3),
    ]);
    expect(p.bundles.map((b) => b.index)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(p.bundles.map((b) => b.quantity)).toEqual([40, 40, 40, 15, 12, 3]);
  });

  it('reports the documented metrics', () => {
    expect(p.metricsBySku).toEqual([
      { sku: 'blanket', requested: 300, delivered: 0, committed: 0, actionable: 300, available: 120, proposed: 120,
        remainingUnmet: 180, minCoveragePermille: 0, proposedMinCoveragePermille: 400, bundles: 3, estimatedKm: 14 },
      { sku: 'jacket', requested: 35, delivered: 0, committed: 0, actionable: 35, available: 30, proposed: 30,
        remainingUnmet: 5, minCoveragePermille: 0, proposedMinCoveragePermille: 750, bundles: 3, estimatedKm: 10 },
    ]);
    expect(p.metricsBySku.reduce((a, m) => a + m.estimatedKm, 0)).toBe(24);
  });

  it('reports per-shelter proposals', () => {
    const got = p.perShelter.map((r) => [r.sku, r.shelterId, r.proposed, r.remainingUnmet]);
    expect(got).toEqual([
      ['blanket', 'shelter-a', 40, 60], ['blanket', 'shelter-b', 40, 60], ['blanket', 'shelter-c', 40, 60],
      ['jacket', 'shelter-a', 15, 5], ['jacket', 'shelter-b', 15, 0],
    ]);
  });

  it('restricts to one sku with skuFilter', () => {
    const only = proposeAllocation(fixtureInput({ skuFilter: 'blanket' }));
    expect(only.skus).toEqual(['blanket']);
    expect(only.bundles).toHaveLength(3);
    expect(only.metricsBySku[0]?.estimatedKm).toBe(14);
  });
});
