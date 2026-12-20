import type { TaskVersionInput } from '@grace/contracts';
import { applyPickup } from '@grace/domain';
import { requireRole, toActorRef } from '../authz';
import { diffFields, updateOp, versionIs } from '../expr';
import { movementId, sk } from '../keys';
import { metaBumpOp } from '../meta-bump';
import { buildMovement, movementOp } from '../movement';
import { commit, withRetry } from '../tx';
import type { Actor } from '../types';
import { assertExpectedVersion, classifyTaskFailure, requireTaskBundle, withStock, type Ctx } from './shared';

export function pickupTask(ctx: Ctx, actor: Actor, taskId: string, input: TaskVersionInput) {
  requireRole(actor, 'VOLUNTEER');
  return withRetry(async () => {
    const { task, stock, revision } = await requireTaskBundle(ctx, taskId);
    const now = ctx.now();
    const effect = applyPickup(task, stock, toActorRef(actor), now);
    assertExpectedVersion(task.version, input.expectedVersion);
    const nextStock = withStock(stock, effect.stock);
    const movement = buildMovement(ctx, actor, {
      id: movementId.pickup(taskId), type: 'PICKUP', pointId: task.pointId, shelterId: task.shelterId,
      sku: task.sku, quantity: task.quantity, taskId, planId: task.planId, deltas: effect.stockDelta,
    });
    return commit(ctx, {
      items: [
        updateOp(ctx, { sk: sk.task(taskId), set: diffFields(task, effect.task), cond: versionIs(task.version) }),
        updateOp(ctx, { sk: sk.stock(stock.pointId, stock.sku), set: diffFields(stock, nextStock), cond: versionIs(stock.version) }),
        movementOp(ctx, movement),
        metaBumpOp(ctx, now),
      ],
      result: { task: effect.task, stock: nextStock, revision: revision + 1 },
      classify: classifyTaskFailure(ctx, taskId, (t) => t.state === 'CLAIMED'),
    });
  });
}
