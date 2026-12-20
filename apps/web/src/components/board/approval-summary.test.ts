import type { Bundle } from '@grace/contracts';
import { describe, expect, it } from 'vitest';
import { summarizeApproval } from './approval-summary';
import { boardPoints, boardShelters } from './plan-fixture';

const b = (index: number, pointId: string, shelterId: string, sku: string, quantity: number): Bundle => ({ index, pointId, shelterId, sku, quantity });
const points = [
  { pointId: 'north', name: 'North', order: 1, stock: [{ sku: 'blanket', available: 80, reserved: 0, inTransit: 0, delivered: 0, lost: 0, receivedTotal: 80, version: 1 }, { sku: 'jacket', available: 18, reserved: 2, inTransit: 0, delivered: 0, lost: 0, receivedTotal: 20, version: 1 }] },
  { pointId: 'south', name: 'South', order: 2, stock: [{ sku: 'jacket', available: 12, reserved: 0, inTransit: 0, delivered: 0, lost: 0, receivedTotal: 12, version: 1 }] },
];
const need = (shelterId: string, sku: string, requested: number, delivered = 0, committed = 0) => ({ needId: shelterId + sku, shelterId, sku, requested, delivered, committed, actionable: 0, urgent: false, overCommitted: false, version: 1, updatedAt: '' });
const shelters = [
  { shelterId: 'oak', name: 'Oak', order: 1, needs: [need('oak', 'blanket', 100), need('oak', 'jacket', 15, 0, 0)] },
  { shelterId: 'pine', name: 'Pine', order: 2, needs: [need('pine', 'blanket', 40)] },
  { shelterId: 'maple', name: 'Maple', order: 3, needs: [need('maple', 'jacket', 10, 5, 4)] },
];
const six = [
  b(1, 'north', 'oak', 'blanket', 40), b(2, 'north', 'pine', 'blanket', 40),
  b(3, 'south', 'maple', 'jacket', 12), b(4, 'north', 'oak', 'jacket', 15), b(5, 'north', 'maple', 'jacket', 3),
];

describe('summarizeApproval', () => {
  it('aggregates by point/sku and shelter/sku in board order', () => {
    const s = summarizeApproval(six, points, shelters);
    expect(s.taskCount).toBe(5);
    expect(s.sources.map((r) => [r.pointId, r.sku, r.quantity])).toEqual([['north', 'blanket', 80], ['north', 'jacket', 18], ['south', 'jacket', 12]]);
    expect(s.sources[0]).toMatchObject({ availableBefore: 80, availableAfter: 0, reservedBefore: 0, reservedAfter: 80, insufficient: false });
    expect(s.sources[1]).toMatchObject({ availableBefore: 18, availableAfter: 0, reservedBefore: 2, reservedAfter: 20, insufficient: false });
    expect(s.needs.map((r) => [r.shelterId, r.sku, r.quantity])).toEqual([['oak', 'blanket', 40], ['oak', 'jacket', 15], ['pine', 'blanket', 40], ['maple', 'jacket', 15]]);
    expect(s.needs[0]).toMatchObject({ committedBefore: 0, committedAfter: 40, actionableBefore: 100, actionableAfter: 60 });
  });

  it('subtracts delivered, clamps actionable at 0', () => {
    const maple = summarizeApproval(six, points, shelters).needs.find((r) => r.shelterId === 'maple')!;
    expect(maple).toMatchObject({ committedBefore: 4, committedAfter: 19, actionableBefore: 1, actionableAfter: 0 });
  });

  it('flags insufficient and missing rows', () => {
    const s = summarizeApproval([b(1, 'south', 'oak', 'jacket', 13), b(2, 'ghost', 'nobody', 'x', 5)], points, shelters);
    expect(s.sources.find((r) => r.pointId === 'south')?.insufficient).toBe(true);
    const ghost = s.sources.find((r) => r.pointId === 'ghost')!;
    expect(ghost).toMatchObject({ availableBefore: 0, reservedBefore: 0, insufficient: true });
    expect(s.needs.find((r) => r.shelterId === 'nobody')).toMatchObject({ committedBefore: 0, actionableBefore: 0, actionableAfter: 0 });
  });

  it('handles empty bundles', () => {
    expect(summarizeApproval([], boardPoints, boardShelters)).toEqual({ taskCount: 0, sources: [], needs: [] });
  });
});
