import type { BoardResponse, Bundle } from '@grace/contracts';

type Points = BoardResponse['points'];
type Shelters = BoardResponse['shelters'];

export type SourceRow = {
  pointId: string; sku: string; quantity: number;
  availableBefore: number; availableAfter: number; reservedBefore: number; reservedAfter: number; insufficient: boolean;
};
export type NeedRow = {
  shelterId: string; sku: string; quantity: number;
  committedBefore: number; committedAfter: number; actionableBefore: number; actionableAfter: number;
};
export type ApprovalSummary = { taskCount: number; sources: SourceRow[]; needs: NeedRow[] };

/** Sums quantity per `${id}\u0000${sku}` key, keeping the first-seen id/sku. */
function aggregate(bundles: Bundle[], idOf: (b: Bundle) => string) {
  const map = new Map<string, { id: string; sku: string; quantity: number }>();
  for (const b of bundles) {
    const key = `${idOf(b)}\u0000${b.sku}`;
    const row = map.get(key) ?? { id: idOf(b), sku: b.sku, quantity: 0 };
    row.quantity += b.quantity;
    map.set(key, row);
  }
  return [...map.values()];
}

function sorter<T extends { sku: string }>(rank: Map<string, number>, id: (r: T) => string) {
  return (a: T, b: T) => (rank.get(id(a)) ?? Infinity) - (rank.get(id(b)) ?? Infinity) || id(a).localeCompare(id(b)) || a.sku.localeCompare(b.sku);
}

export function summarizeApproval(bundles: Bundle[], points: Points, shelters: Shelters): ApprovalSummary {
  const pointRank = new Map(points.map((p) => [p.pointId, p.order]));
  const shelterRank = new Map(shelters.map((s) => [s.shelterId, s.order]));

  const sources = aggregate(bundles, (b) => b.pointId).map(({ id, sku, quantity }): SourceRow => {
    const stock = points.find((p) => p.pointId === id)?.stock.find((s) => s.sku === sku);
    const availableBefore = stock?.available ?? 0;
    const reservedBefore = stock?.reserved ?? 0;
    return {
      pointId: id, sku, quantity, availableBefore, availableAfter: availableBefore - quantity,
      reservedBefore, reservedAfter: reservedBefore + quantity, insufficient: !stock || quantity > availableBefore,
    };
  }).sort(sorter<SourceRow>(pointRank, (r) => r.pointId));

  const needs = aggregate(bundles, (b) => b.shelterId).map(({ id, sku, quantity }): NeedRow => {
    const need = shelters.find((s) => s.shelterId === id)?.needs.find((n) => n.sku === sku);
    const committedBefore = need?.committed ?? 0;
    const open = (committed: number) => Math.max(0, (need?.requested ?? 0) - (need?.delivered ?? 0) - committed);
    return {
      shelterId: id, sku, quantity, committedBefore, committedAfter: committedBefore + quantity,
      actionableBefore: open(committedBefore), actionableAfter: open(committedBefore + quantity),
    };
  }).sort(sorter<NeedRow>(shelterRank, (r) => r.shelterId));

  return { taskCount: bundles.length, sources, needs };
}
