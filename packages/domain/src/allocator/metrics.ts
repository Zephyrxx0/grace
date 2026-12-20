import type { Bundle, SkuMetrics } from '@grace/contracts';
import { minCoverage } from '../math';
import type { SkuAllocation } from './sku-plan';

type Distances = Record<string, Record<string, number>>;

const sumBy = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((acc, x) => acc + f(x), 0);

function estimatedKm(bundles: readonly Bundle[], distances: Distances): number {
  return sumBy(bundles, (b) => distances[b.pointId]?.[b.shelterId] ?? 0);
}

export function buildMetrics(alloc: SkuAllocation, bundles: readonly Bundle[], distances: Distances): SkuMetrics {
  const outcomes = alloc.outcomes;
  const counters = outcomes
    .filter((o) => o.need.requested > 0)
    .map((o) => ({ ...o.need, proposed: o.proposed }));
  const own = bundles.filter((b) => b.sku === alloc.sku);
  return {
    sku: alloc.sku,
    requested: sumBy(outcomes, (o) => o.need.requested),
    delivered: sumBy(outcomes, (o) => o.need.delivered),
    committed: sumBy(outcomes, (o) => o.need.committed),
    actionable: sumBy(outcomes, (o) => o.need.actionable),
    available: alloc.available,
    proposed: sumBy(outcomes, (o) => o.proposed),
    remainingUnmet: sumBy(outcomes, (o) => Math.max(0, o.need.actionable - o.proposed)),
    minCoveragePermille: minCoverage(counters),
    proposedMinCoveragePermille: minCoverage(counters, (c) => c.proposed),
    bundles: own.length,
    estimatedKm: estimatedKm(own, distances),
  };
}
