import type { Transfer } from '@grace/contracts';
import { actionable } from '../math';
import { byShelter } from './compare';
import { assignSources } from './sources';
import type { AllocationInput, NeedInput, OrderedNeed } from './types';
import { waterFill } from './waterfill';

export type NeedOutcome = {
  need: OrderedNeed;
  proposed: number;
  /** Size of the eligible urgent/standard group this need competed in; 0 if excluded. */
  groupSize: number;
  unrouted: number;
};

export type SkuAllocation = {
  sku: string;
  outcomes: NeedOutcome[];
  transfers: Transfer[];
  warnings: string[];
  available: number;
  leftover: number;
  urgentProposed: number;
};

export function orderNeeds(input: AllocationInput, needs: readonly NeedInput[]): OrderedNeed[] {
  const orderOf = new Map(input.shelters.map((s) => [s.id, s.order]));
  return needs
    .map((n) => ({ ...n, order: orderOf.get(n.shelterId) ?? Number.MAX_SAFE_INTEGER, actionable: actionable(n) }))
    .sort((a, b) => byShelter({ order: a.order, shelterId: a.shelterId }, { order: b.order, shelterId: b.shelterId }));
}

function stockByPoint(input: AllocationInput, sku: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of input.stocks) {
    if (s.sku === sku) map.set(s.pointId, (map.get(s.pointId) ?? 0) + s.available);
  }
  return map;
}

const sumValues = (m: Iterable<number>) => [...m].reduce((a, b) => a + b, 0);

/** Allocate one SKU: urgent group first, leftover to standard, then assign nearest sources. */
export function allocateSku(input: AllocationInput, sku: string, needs: readonly NeedInput[]): SkuAllocation {
  const ordered = orderNeeds(input, needs);
  const eligible = ordered.filter((n) => n.actionable > 0);
  const urgent = eligible.filter((n) => n.urgent);
  const standard = eligible.filter((n) => !n.urgent);

  const pointStock = stockByPoint(input, sku);
  const available = sumValues(pointStock.values());
  const urgentAlloc = waterFill(urgent, available);
  const standardAlloc = waterFill(standard, available - sumValues(urgentAlloc.values()));

  const requests = [...urgent, ...standard].map((n) => ({
    shelterId: n.shelterId,
    quantity: (n.urgent ? urgentAlloc : standardAlloc).get(n.shelterId) ?? 0,
  }));
  const { transfers, sourced, warnings } = assignSources({ sku, requests, pointStock, distances: input.distances });

  const groupSizeOf = (n: OrderedNeed) => (n.actionable === 0 ? 0 : n.urgent ? urgent.length : standard.length);
  const outcomes = ordered.map((need) => {
    const proposed = sourced.get(need.shelterId) ?? 0;
    const wanted = (need.urgent ? urgentAlloc : standardAlloc).get(need.shelterId) ?? 0;
    return { need, proposed, groupSize: groupSizeOf(need), unrouted: wanted - proposed };
  });
  const urgentProposed = outcomes.filter((o) => o.need.urgent).reduce((a, o) => a + o.proposed, 0);
  return { sku, outcomes, transfers, warnings, available, leftover: sumValues(pointStock.values()), urgentProposed };
}
