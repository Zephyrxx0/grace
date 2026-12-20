import type { ResolveOutcome } from '@grace/contracts';
import { DomainError } from '../errors';
import { applyNeedDelta, applyStockDelta, zeroDelta } from './stock';
import type { ActorRef, Effect, NeedRecord, StockDelta, StockRecord, TaskRecord } from './types';

function assertResolvable(task: TaskRecord, actor: ActorRef): void {
  if (actor.role !== 'COORDINATOR') {
    throw new DomainError('FORBIDDEN', 'Only coordinators can resolve tasks');
  }
  if (
    task.state !== 'PARTIALLY_RECEIVED' ||
    task.remainingExpected !== false ||
    task.unresolvedQty <= 0
  ) {
    throw new DomainError('INVALID_TRANSITION', 'Task has no resolvable shortfall');
  }
}

function resolveStockDelta(u: number, outcome: ResolveOutcome): StockDelta {
  if (outcome === 'RETURNED') return { inTransit: -u, available: u };
  if (outcome === 'LOST') return { inTransit: -u, lost: u };
  return { inTransit: -u, delivered: u };
}

export function applyResolve(
  task: TaskRecord,
  stock: StockRecord,
  need: NeedRecord,
  actor: ActorRef,
  outcome: ResolveOutcome,
  now: string,
): Effect {
  assertResolvable(task, actor);
  const u = task.unresolvedQty;
  const stockD = resolveStockDelta(u, outcome);
  const needDelivered = outcome === 'DELIVERED' ? u : 0;
  return {
    task: {
      ...task,
      unresolvedQty: 0,
      remainingExpected: null,
      resolvedAt: now,
      version: task.version + 1,
      updatedAt: now,
    },
    stock: applyStockDelta(stock, stockD, now),
    need: needDelivered ? applyNeedDelta(need, { delivered: u }, now) : undefined,
    stockDelta: zeroDelta(stockD),
    needDelta: { delivered: needDelivered, committed: 0 },
  };
}
