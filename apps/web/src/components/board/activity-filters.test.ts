import type { MovementView } from '@grace/contracts';
import { describe, expect, it } from 'vitest';
import { filterMovements, sortMovements } from './activity-filters';

const mk = (o: Partial<MovementView>): MovementView => ({
  movementId: 'm1', type: 'RECEIVE_STOCK', pointId: 'p1', sku: 'blanket', quantity: 10,
  bucketDeltas: { available: 0, reserved: 0, inTransit: 0, delivered: 0, lost: 0 },
  actorId: 'u', actorRole: 'ADMIN' as MovementView['actorRole'], actorName: 'Ada', occurredAt: '2025-01-01T10:00:00.000Z', ...o,
});
const list = [
  mk({ movementId: 'a', quantity: 9, occurredAt: '2025-01-01T09:00:00.000Z' }),
  mk({ movementId: 'b', type: 'PICKUP', pointId: 'p2', shelterId: 's1', sku: 'jacket', quantity: 100, occurredAt: '2025-01-01T11:00:00.000Z' }),
  mk({ movementId: 'c', type: 'PICKUP', quantity: 40, occurredAt: '2025-01-01T11:00:00.000Z' }),
];
const ids = (l: MovementView[]) => l.map((m) => m.movementId);

describe('filterMovements', () => {
  it('defaults to all and returns a new array', () => {
    const out = filterMovements(list);
    expect(ids(out)).toEqual(['a', 'b', 'c']);
    expect(out).not.toBe(list);
  });
  it('filters by type, point, shelter and sku together', () => {
    expect(ids(filterMovements(list, { type: 'PICKUP' }))).toEqual(['b', 'c']);
    expect(ids(filterMovements(list, { type: 'PICKUP', pointId: 'p2' }))).toEqual(['b']);
    expect(ids(filterMovements(list, { shelterId: 's1', sku: 'jacket' }))).toEqual(['b']);
    expect(ids(filterMovements(list, { shelterId: 's1', sku: 'blanket' }))).toEqual([]);
  });
});

describe('sortMovements', () => {
  it('newest first with movementId tie-break', () => {
    expect(ids(sortMovements(list, 'newest'))).toEqual(['b', 'c', 'a']);
  });
  it('oldest first with movementId tie-break', () => {
    expect(ids(sortMovements(list, 'oldest'))).toEqual(['a', 'b', 'c']);
  });
  it('quantity numeric descending, no mutation', () => {
    const copy = [...list];
    expect(ids(sortMovements(list, 'quantity'))).toEqual(['b', 'c', 'a']);
    expect(list).toEqual(copy);
  });
  it('quantity ties fall back to time then id', () => {
    const t = [mk({ movementId: 'x', occurredAt: '2025-01-01T08:00:00.000Z' }), mk({ movementId: 'z' }), mk({ movementId: 'y' })];
    expect(ids(sortMovements(t, 'quantity'))).toEqual(['y', 'z', 'x']);
  });
});
