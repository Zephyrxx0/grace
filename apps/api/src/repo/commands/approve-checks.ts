import type { Bundle } from '@grace/contracts';
import { AppError } from '../../errors';
import type { Campaign, NeedRow, PlanRow, StockRow } from '../types';

export type Deltas = {
  stock: Map<string, { pointId: string; sku: string; qty: number }>;
  need: Map<string, { shelterId: string; sku: string; qty: number }>;
};

const MAX_TX_ITEMS = 95;

export function aggregateDeltas(bundles: readonly Bundle[]): Deltas {
  const deltas: Deltas = { stock: new Map(), need: new Map() };
  for (const b of bundles) {
    const sKey = `${b.pointId}|${b.sku}`;
    const nKey = `${b.shelterId}|${b.sku}`;
    const s = deltas.stock.get(sKey) ?? { pointId: b.pointId, sku: b.sku, qty: 0 };
    const n = deltas.need.get(nKey) ?? { shelterId: b.shelterId, sku: b.sku, qty: 0 };
    deltas.stock.set(sKey, { ...s, qty: s.qty + b.quantity });
    deltas.need.set(nKey, { ...n, qty: n.qty + b.quantity });
  }
  return deltas;
}

export function assertPlanFresh(plan: PlanRow, c: Campaign, expectedRevision: number): void {
  if (plan.status !== 'DRAFT') throw new AppError('INVALID_TRANSITION', 'Plan is already approved');
  if (plan.inputRevision !== c.meta.revision || expectedRevision !== c.meta.revision) {
    throw new AppError('STALE_PLAN', 'Planning inputs changed. Generate a new proposal.', {
      currentRevision: c.meta.revision,
    });
  }
  if (c.meta.state !== 'ACTIVE') throw new AppError('INVALID_TRANSITION', 'Campaign is not active');
}

export function assertPlanSize(plan: PlanRow, deltas: Deltas): void {
  if (plan.bundles.length === 0) throw new AppError('EMPTY_PLAN', 'Plan has no bundles to approve');
  const actions = 2 + deltas.stock.size + deltas.need.size + 2 * plan.bundles.length;
  if (plan.bundles.length > 20 || actions > MAX_TX_ITEMS) {
    throw new AppError('PLAN_TOO_LARGE', 'Plan is too large to approve atomically', { actions });
  }
}

/** Every referenced stock row and need must still cover its aggregate delta. */
export function resolveRows(c: Campaign, deltas: Deltas): { stocks: Map<string, StockRow>; needs: Map<string, NeedRow> } {
  const stocks = new Map<string, StockRow>();
  const needs = new Map<string, NeedRow>();
  for (const [key, d] of deltas.stock) {
    const row = c.stocks.find((s) => s.pointId === d.pointId && s.sku === d.sku);
    if (!row || row.available < d.qty) throw new AppError('INSUFFICIENT_STOCK', 'Not enough available stock');
    stocks.set(key, row);
  }
  for (const [key, d] of deltas.need) {
    const row = c.needs.find((n) => n.shelterId === d.shelterId && n.sku === d.sku);
    if (!row || row.requested - row.delivered - row.committed < d.qty) {
      throw new AppError('INSUFFICIENT_STOCK', 'Need no longer has room for this plan');
    }
    needs.set(key, row);
  }
  return { stocks, needs };
}
