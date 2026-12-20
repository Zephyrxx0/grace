import type { PlanView } from '@grace/contracts';

const bundle = (index: number, pointId: string, shelterId: string, sku: string, quantity: number) => ({ index, pointId, shelterId, sku, quantity });
const bundles = [
  bundle(1, 'p1', 'shelter-a', 'blanket', 40), bundle(2, 'p1', 'shelter-b', 'blanket', 30), bundle(3, 'p2', 'shelter-c', 'blanket', 20),
  bundle(4, 'p1', 'shelter-a', 'jacket', 10), bundle(5, 'p2', 'shelter-b', 'jacket', 10), bundle(6, 'p2', 'shelter-c', 'jacket', 5),
];

export const planFixture: PlanView = {
  policy: 'URGENT_THEN_FAIR', skus: ['blanket', 'jacket'],
  transfers: bundles.map(({ pointId, shelterId, sku, quantity }) => ({ pointId, shelterId, sku, quantity })),
  bundles,
  laneDistances: [
    { pointId: 'p1', shelterId: 'shelter-a', distanceKm: 2 }, { pointId: 'p1', shelterId: 'shelter-b', distanceKm: 5 },
    { pointId: 'p2', shelterId: 'shelter-c', distanceKm: 6 }, { pointId: 'p2', shelterId: 'shelter-b', distanceKm: 3 },
  ],
  perShelter: [{
    shelterId: 'shelter-c', sku: 'blanket', requested: 50, delivered: 0, committed: 10, actionable: 40, proposed: 20, remainingUnmet: 20,
    reasonCodes: ['LIMITED_STOCK'], explanation: 'Pine Shelter gets 20 of 40 blankets because stock is limited.',
  }],
  metricsBySku: [
    { sku: 'blanket', requested: 100, delivered: 0, committed: 10, actionable: 90, available: 90, proposed: 90, remainingUnmet: 0, minCoveragePermille: 500, proposedMinCoveragePermille: 800, bundles: 3, estimatedKm: 12 },
    { sku: 'jacket', requested: 40, delivered: 0, committed: 0, actionable: 40, available: 25, proposed: 25, remainingUnmet: 15, minCoveragePermille: 0, proposedMinCoveragePermille: 600, bundles: 3, estimatedKm: 9 },
  ],
  warnings: ['URGENT_UNMET:shelter-c:blanket', 'NO_STOCK:jacket', 'FOO_BAR'],
  planId: 'plan-1', status: 'DRAFT', effectiveStatus: 'DRAFT', inputRevision: 7, scope: {},
  createdAt: '2025-01-01T10:20:30.000Z', createdBy: 'coordinator', version: 1,
};

export const names = {
  point: (id: string) => ({ p1: 'North Depot', p2: 'South Depot' })[id] ?? id,
  shelter: (id: string) => ({ 'shelter-a': 'Oak Shelter', 'shelter-b': 'Maple Shelter', 'shelter-c': 'Pine Shelter' })[id] ?? id,
};

type Board = import('@grace/contracts').BoardResponse;
const stock = (sku: string, available: number, reserved = 0) => ({ sku, available, reserved, inTransit: 0, delivered: 0, lost: 0, receivedTotal: available, version: 1 });
const need = (shelterId: string, sku: string, requested: number, committed = 0) => ({
  needId: `${shelterId}-${sku}`, shelterId, sku, requested, delivered: 0, committed, actionable: Math.max(0, requested - committed),
  urgent: false, overCommitted: false, version: 1, updatedAt: '2025-01-01T10:00:00.000Z',
});

/** Board-shaped balances that cover `planFixture` in full. */
export const boardPoints: Board['points'] = [
  { pointId: 'p1', name: 'North Depot', order: 1, stock: [stock('blanket', 80), stock('jacket', 10)] },
  { pointId: 'p2', name: 'South Depot', order: 2, stock: [stock('blanket', 20), stock('jacket', 15)] },
];
export const boardShelters: Board['shelters'] = [
  { shelterId: 'shelter-a', name: 'Oak Shelter', order: 1, needs: [need('shelter-a', 'blanket', 100), need('shelter-a', 'jacket', 10)] },
  { shelterId: 'shelter-b', name: 'Maple Shelter', order: 2, needs: [need('shelter-b', 'blanket', 30), need('shelter-b', 'jacket', 10)] },
  { shelterId: 'shelter-c', name: 'Pine Shelter', order: 3, needs: [need('shelter-c', 'blanket', 50, 10), need('shelter-c', 'jacket', 5)] },
];
