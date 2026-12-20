import { DomainError } from '../errors';
import { applyNeedDelta, applyStockDelta, zeroDelta } from './stock';
import type { ActorRef, Effect, NeedRecord, StockRecord, TaskRecord } from './types';

export function applyCancel(
  task: TaskRecord,
  stock: StockRecord,
  need: NeedRecord,
  actor: ActorRef,
  now: string,
  reason: string,
): Effect {
  if (actor.role !== 'COORDINATOR') {
    throw new DomainError('FORBIDDEN', 'Only coordinators can cancel tasks');
  }
  if (task.state !== 'OPEN' && task.state !== 'CLAIMED') {
    throw new DomainError('INVALID_TRANSITION', `Cannot cancel from ${task.state}`);
  }
  const q = task.quantity;
  const stockD = { reserved: -q, available: q };
  return {
    task: {
      ...task,
      state: 'CANCELLED',
      cancelledAt: now,
      cancelledBy: actor.sub,
      cancelReason: reason,
      version: task.version + 1,
      updatedAt: now,
    },
    stock: applyStockDelta(stock, stockD, now),
    need: applyNeedDelta(need, { committed: -q }, now),
    stockDelta: zeroDelta(stockD),
    needDelta: { delivered: 0, committed: -q },
  };
}
