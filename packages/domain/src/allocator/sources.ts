import type { Transfer } from '@grace/contracts';
import { compareText } from './compare';

export type SourceRequest = { shelterId: string; quantity: number };

export type SourceResult = {
  transfers: Transfer[];
  sourced: Map<string, number>;
  warnings: string[];
};

type Args = {
  sku: string;
  /** Needs in allocation order. */
  requests: readonly SourceRequest[];
  /** Mutated: remaining available stock per pointId. */
  pointStock: Map<string, number>;
  distances: Record<string, Record<string, number>>;
};

type Leg = { pointId: string; km: number };

function routedPoints(args: Args, shelterId: string, warnings: Set<string>): Leg[] {
  const legs: Leg[] = [];
  for (const [pointId, stock] of args.pointStock) {
    if (stock <= 0) continue;
    const km = args.distances[pointId]?.[shelterId];
    if (km === undefined) warnings.add(`NO_ROUTE:${pointId}:${shelterId}`);
    else legs.push({ pointId, km });
  }
  return legs.sort((a, b) => a.km - b.km || compareText(a.pointId, b.pointId));
}

/** Fill each request from the nearest points that still hold stock. */
export function assignSources(args: Args): SourceResult {
  const transfers: Transfer[] = [];
  const sourced = new Map<string, number>();
  const warnings = new Set<string>();
  for (const req of args.requests) {
    let remaining = req.quantity;
    const legs = remaining > 0 ? routedPoints(args, req.shelterId, warnings) : [];
    for (const leg of legs) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, args.pointStock.get(leg.pointId) ?? 0);
      args.pointStock.set(leg.pointId, (args.pointStock.get(leg.pointId) ?? 0) - take);
      transfers.push({ pointId: leg.pointId, shelterId: req.shelterId, sku: args.sku, quantity: take });
      remaining -= take;
    }
    sourced.set(req.shelterId, req.quantity - remaining);
    if (remaining > 0) warnings.add(`NO_ROUTE:${args.sku}:${req.shelterId}`);
  }
  return { transfers, sourced, warnings: [...warnings] };
}
