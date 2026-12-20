import { applyNeedDelta, applyStockDelta, zeroDelta } from '@grace/domain';
import type { Bundle } from '@grace/contracts';
import { diffFields, putOp, updateOp, versionIs, type TxItem } from '../expr';
import { taskItem } from '../items';
import { sk, taskIdFor, movementId } from '../keys';
import { buildMovement, movementOp } from '../movement';
import type { Actor, MovementRow, NeedRow, PlanRow, StockRow, TaskRow } from '../types';
import type { Deltas } from './approve-checks';
import type { Ctx } from './shared';

export function stockItems(ctx: Ctx, rows: Map<string, StockRow>, deltas: Deltas, now: string): TxItem[] {
  return [...deltas.stock].map(([key, d]) => {
    const row = rows.get(key) as StockRow;
    const next = { ...row, ...applyStockDelta(row, { available: -d.qty, reserved: d.qty }, now) };
    return updateOp(ctx, { sk: sk.stock(row.pointId, row.sku), set: diffFields(row, next), cond: versionIs(row.version) });
  });
}

export function needItems(ctx: Ctx, rows: Map<string, NeedRow>, deltas: Deltas, now: string): TxItem[] {
  return [...deltas.need].map(([key, d]) => {
    const row = rows.get(key) as NeedRow;
    const next = { ...row, ...applyNeedDelta(row, { committed: d.qty }, now) };
    return updateOp(ctx, { sk: sk.need(row.shelterId, row.sku), set: diffFields(row, next), cond: versionIs(row.version) });
  });
}

export function buildTask(plan: PlanRow, b: Bundle, now: string): TaskRow {
  return {
    taskId: taskIdFor(plan.planId, b.index), planId: plan.planId, index: b.index,
    pointId: b.pointId, shelterId: b.shelterId, sku: b.sku, quantity: b.quantity,
    state: 'OPEN', receivedQty: 0, unresolvedQty: 0, remainingExpected: null, version: 1, updatedAt: now,
  };
}

export function taskAndMovementItems(
  ctx: Ctx, actor: Actor, plan: PlanRow, tasks: TaskRow[],
): { items: TxItem[]; movements: MovementRow[] } {
  const movements = tasks.map((t) =>
    buildMovement(ctx, actor, {
      id: movementId.approve(t.taskId), type: 'PLAN_APPROVED', pointId: t.pointId, shelterId: t.shelterId,
      sku: t.sku, quantity: t.quantity, taskId: t.taskId, planId: plan.planId,
      deltas: zeroDelta({ available: -t.quantity, reserved: t.quantity }),
    }),
  );
  const items = [...tasks.map((t) => putOp(ctx, taskItem(t))), ...movements.map((m) => movementOp(ctx, m))];
  return { items, movements };
}
