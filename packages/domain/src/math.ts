import type { SkuSummary } from '@grace/contracts';

export type NeedCounters = { requested: number; delivered: number; committed: number };
export type NeedSummaryInput = NeedCounters & { sku: string; urgent: boolean };
export type StockSummaryInput = {
  sku: string;
  available: number;
  reserved: number;
  inTransit: number;
  delivered: number;
  lost: number;
};

export const actionable = (n: NeedCounters): number =>
  Math.max(0, n.requested - n.delivered - n.committed);

export const isOverCommitted = (n: NeedCounters): boolean =>
  n.requested < n.delivered + n.committed;

/** Floored permille coverage; null when nothing was requested. */
export function coveragePermille(base: number, requested: number): number | null {
  if (requested <= 0) return null;
  return Math.floor((1000 * Math.min(base, requested)) / requested);
}

export function minCoverage<T extends NeedCounters>(
  needs: readonly T[],
  extraFor: (n: T) => number = () => 0,
): number | null {
  let min: number | null = null;
  for (const n of needs) {
    const c = coveragePermille(n.delivered + n.committed + extraFor(n), n.requested);
    if (c !== null && (min === null || c < min)) min = c;
  }
  return min;
}

const sum = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((acc, x) => acc + f(x), 0);

export function summarizeSkus(
  stocks: readonly StockSummaryInput[],
  needs: readonly NeedSummaryInput[],
  skus: readonly string[],
): SkuSummary[] {
  return [...skus].sort().map((sku) => {
    const st = stocks.filter((s) => s.sku === sku);
    const nd = needs.filter((n) => n.sku === sku);
    return {
      sku,
      available: sum(st, (s) => s.available),
      reserved: sum(st, (s) => s.reserved),
      inTransit: sum(st, (s) => s.inTransit),
      delivered: sum(st, (s) => s.delivered),
      lost: sum(st, (s) => s.lost),
      requested: sum(nd, (n) => n.requested),
      committed: sum(nd, (n) => n.committed),
      actionable: sum(nd, actionable),
      urgentActionable: sum(nd.filter((n) => n.urgent), actionable),
      minCoveragePermille: minCoverage(nd.filter((n) => n.requested > 0)),
    };
  });
}
