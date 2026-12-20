import type { CancelTaskInput, MovementType, ResolveTaskInput } from '@grace/contracts';
import { applyCancel, applyResolve, type Effect } from '@grace/domain';
import { requireRole, toActorRef } from '../authz';
import { diffFields, updateOp, versionIs, type TxItem } from '../expr';
import { movementId, sk } from '../keys';
import { metaBumpOp } from '../meta-bump';
import { buildMovement, movementOp } from '../movement';
import { commit, withRetry } from '../tx';
import type { Actor, TaskRow } from '../types';
import {
  assertExpectedVersion, classifyTaskFailure, requireTaskBundle, withNeed, withStock, type Ctx, type TaskBundle,
} from './shared';

type Kind = { id: string; type: MovementType; quantity: number; note?: string };

/** Shared write set for cancel and resolve: task, stock, optional need, movement, revision. */
function commitEffect(ctx: Ctx, actor: Actor, b: TaskBundle, effect: Effect, kind: Kind, isLegal: (t: TaskRow) => boolean) {
  const now = effect.task.updatedAt;
  const stock = withStock(b.stock, effect.stock);
  const need = withNeed(b.need, effect.need);
  const movement = buildMovement(ctx, actor, {
    id: kind.id, type: kind.type, pointId: b.task.pointId, shelterId: b.task.shelterId, sku: b.task.sku,
    quantity: kind.quantity, taskId: b.task.taskId, planId: b.task.planId, deltas: effect.stockDelta, note: kind.note,
  });
  const items: TxItem[] = [
    updateOp(ctx, { sk: sk.task(b.task.taskId), set: diffFields(b.task, effect.task), cond: versionIs(b.task.version) }),
    updateOp(ctx, { sk: sk.stock(stock.pointId, stock.sku), set: diffFields(b.stock, stock), cond: versionIs(b.stock.version) }),
    ...(effect.need
      ? [updateOp(ctx, { sk: sk.need(need.shelterId, need.sku), set: diffFields(b.need, need), cond: versionIs(b.need.version) })]
      : []),
    movementOp(ctx, movement),
    metaBumpOp(ctx, now),
  ];
  return commit(ctx, {
    items,
    result: { task: effect.task, stock, need, revision: b.revision + 1 },
    classify: classifyTaskFailure(ctx, b.task.taskId, isLegal),
  });
}

export function cancelTask(ctx: Ctx, actor: Actor, taskId: string, input: CancelTaskInput) {
  requireRole(actor, 'COORDINATOR');
  return withRetry(async () => {
    const b = await requireTaskBundle(ctx, taskId);
    const effect = applyCancel(b.task, b.stock, b.need, toActorRef(actor), ctx.now(), input.reason);
    assertExpectedVersion(b.task.version, input.expectedVersion);
    const kind: Kind = { id: movementId.cancel(taskId), type: 'CANCEL', quantity: b.task.quantity, note: input.reason };
    return commitEffect(ctx, actor, b, effect, kind, (t) => t.state === 'OPEN' || t.state === 'CLAIMED');
  });
}

export function resolveTask(ctx: Ctx, actor: Actor, taskId: string, input: ResolveTaskInput) {
  requireRole(actor, 'COORDINATOR');
  return withRetry(async () => {
    const b = await requireTaskBundle(ctx, taskId);
    const effect = applyResolve(b.task, b.stock, b.need, toActorRef(actor), input.outcome, ctx.now());
    assertExpectedVersion(b.task.version, input.expectedVersion);
    const kind: Kind = {
      id: movementId.resolve(taskId, input.outcome), type: `RESOLVE_${input.outcome}`, quantity: b.task.unresolvedQty,
    };
    const legal = (t: TaskRow) => t.state === 'PARTIALLY_RECEIVED' && t.remainingExpected === false && t.unresolvedQty > 0;
    return commitEffect(ctx, actor, b, effect, kind, legal);
  });
}
