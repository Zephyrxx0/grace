import type { ReceiveTaskInput } from '@grace/contracts';
import { applyReceive } from '@grace/domain';
import { AppError } from '../../errors';
import { requireOwnShelter, requireRole } from '../authz';
import { diffFields, updateOp, versionIs, type TxItem } from '../expr';
import { movementId, sk } from '../keys';
import { metaBumpOp } from '../meta-bump';
import { buildMovement, movementOp } from '../movement';
import { getMovement, getTask } from '../read';
import { commit, withRetry } from '../tx';
import type { Actor, TaskRow } from '../types';
import { assertExpectedVersion, loadTaskBundle, withNeed, withStock, type Ctx } from './shared';

const isReceivable = (t: TaskRow) =>
  t.state === 'PICKED_UP' || (t.state === 'PARTIALLY_RECEIVED' && t.remainingExpected === true);

function classifyReceiveFailure(ctx: Ctx, taskId: string, requestId: string) {
  return async (): Promise<never> => {
    if (await getMovement(ctx, movementId.receive(requestId))) {
      throw new AppError('DUPLICATE_REQUEST', 'This receipt was already recorded');
    }
    const task = await getTask(ctx, taskId);
    if (!task) throw new AppError('NOT_FOUND', 'Task not found');
    if (!isReceivable(task)) throw new AppError('INVALID_TRANSITION', `Task is ${task.state}`, { state: task.state });
    throw new AppError('VERSION_CONFLICT', 'The task changed; refresh and retry');
  };
}

export function receiveTask(ctx: Ctx, actor: Actor, taskId: string, input: ReceiveTaskInput) {
  requireRole(actor, 'COORDINATOR', 'SHELTER');
  return withRetry(async () => {
    const bundle = await loadTaskBundle(ctx, taskId);
    if (!bundle) {
      if (actor.role === 'SHELTER') throw new AppError('FORBIDDEN', 'You can only act on your own shelter');
      throw new AppError('NOT_FOUND', 'Task not found');
    }
    const { task, stock, need, revision } = bundle;
    requireOwnShelter(actor, task.shelterId);
    if (await getMovement(ctx, movementId.receive(input.requestId))) {
      throw new AppError('DUPLICATE_REQUEST', 'This receipt was already recorded');
    }
    const now = ctx.now();
    const effect = applyReceive(task, need, stock, input, now);
    assertExpectedVersion(task.version, input.expectedVersion);
    const nextStock = withStock(stock, effect.stock);
    const nextNeed = withNeed(need, effect.need);
    const movement = buildMovement(ctx, actor, {
      id: movementId.receive(input.requestId), type: 'RECEIPT', pointId: task.pointId, shelterId: task.shelterId,
      sku: task.sku, quantity: input.receivedQuantity, taskId, planId: task.planId,
      deltas: effect.stockDelta, requestId: input.requestId, note: input.note,
    });
    const items: TxItem[] = [
      updateOp(ctx, { sk: sk.task(taskId), set: diffFields(task, effect.task), cond: versionIs(task.version) }),
      ...(effect.stock ? [updateOp(ctx, { sk: sk.stock(stock.pointId, stock.sku), set: diffFields(stock, nextStock), cond: versionIs(stock.version) })] : []),
      ...(effect.need ? [updateOp(ctx, { sk: sk.need(need.shelterId, need.sku), set: diffFields(need, nextNeed), cond: versionIs(need.version) })] : []),
      movementOp(ctx, movement),
      metaBumpOp(ctx, now),
    ];
    return commit(ctx, {
      items,
      result: { task: effect.task, need: nextNeed, stock: nextStock, revision: revision + 1 },
      classify: classifyReceiveFailure(ctx, taskId, input.requestId),
    });
  });
}
