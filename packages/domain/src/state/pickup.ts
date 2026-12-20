import { DomainError } from '../errors';
import { applyStockDelta, zeroDelta } from './stock';
import type { ActorRef, Effect, StockRecord, TaskRecord } from './types';

export function applyPickup(
  task: TaskRecord,
  stock: StockRecord,
  actor: ActorRef,
  now: string,
): Effect {
  if (task.state !== 'CLAIMED') {
    throw new DomainError('INVALID_TRANSITION', `Cannot pick up from ${task.state}`);
  }
  if (task.claimedBy !== actor.sub) {
    throw new DomainError('FORBIDDEN', 'Only the claimant can pick up');
  }
  const q = task.quantity;
  const delta = { reserved: -q, inTransit: q };
  return {
    task: { ...task, state: 'PICKED_UP', pickedUpAt: now, version: task.version + 1, updatedAt: now },
    stock: applyStockDelta(stock, delta, now),
    stockDelta: zeroDelta(delta),
    needDelta: { delivered: 0, committed: 0 },
  };
}
