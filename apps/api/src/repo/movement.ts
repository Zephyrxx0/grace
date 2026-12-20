import type { MovementType, StockBuckets } from '@grace/contracts';
import { movementItem } from './items';
import { putOp, type TxItem } from './expr';
import type { Actor, MovementRow, RepoContext } from './types';

type Spec = {
  id: string;
  type: MovementType;
  pointId: string;
  sku: string;
  quantity: number;
  deltas: StockBuckets;
  shelterId?: string;
  taskId?: string;
  planId?: string;
  requestId?: string;
  note?: string;
};

export function buildMovement(ctx: Pick<RepoContext, 'now'>, actor: Actor, s: Spec): MovementRow {
  return {
    movementId: s.id,
    type: s.type,
    pointId: s.pointId,
    shelterId: s.shelterId,
    taskId: s.taskId,
    planId: s.planId,
    sku: s.sku,
    quantity: s.quantity,
    bucketDeltas: s.deltas,
    actorId: actor.sub,
    actorRole: actor.role,
    occurredAt: ctx.now(),
    requestId: s.requestId,
    note: s.note,
  };
}

export const movementOp = (ctx: Pick<RepoContext, 'table'>, m: MovementRow): TxItem =>
  putOp(ctx, movementItem(m));
