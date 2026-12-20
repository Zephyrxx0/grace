import { DomainError } from '../errors';
import { applyNeedDelta, applyStockDelta, isZeroStockDelta, zeroDelta } from './stock';
import type { Effect, NeedRecord, ReceiveInput, StockRecord, TaskRecord } from './types';

function assertReceivable(task: TaskRecord): void {
  const ok =
    task.state === 'PICKED_UP' ||
    (task.state === 'PARTIALLY_RECEIVED' && task.remainingExpected === true);
  if (!ok) throw new DomainError('INVALID_TRANSITION', `Cannot receive in ${task.state}`);
}

function assertQuantity(r: number, outstanding: number): void {
  if (!Number.isInteger(r) || r < 0 || r > outstanding) {
    throw new DomainError('INVALID_INPUT', 'receivedQuantity out of range', { outstanding });
  }
}

function nextTask(task: TaskRecord, r: number, u: number, flag: boolean, now: string): TaskRecord {
  return {
    ...task,
    state: u === 0 ? 'DELIVERED' : 'PARTIALLY_RECEIVED',
    receivedQty: task.receivedQty + r,
    unresolvedQty: u,
    remainingExpected: u === 0 ? null : flag,
    receivedAt: now,
    version: task.version + 1,
    updatedAt: now,
  };
}

export function applyReceive(
  task: TaskRecord,
  need: NeedRecord,
  stock: StockRecord,
  input: ReceiveInput,
  now: string,
): Effect {
  assertReceivable(task);
  const r = input.receivedQuantity;
  const outstanding = task.quantity - task.receivedQty;
  assertQuantity(r, outstanding);
  const u = outstanding - r;
  const stockD = { inTransit: -r, delivered: r };
  const needD = { delivered: r, committed: -(r + (!input.remainingExpected && u > 0 ? u : 0)) };
  const changed = !isZeroStockDelta(stockD);
  const needChanged = needD.delivered !== 0 || needD.committed !== 0;
  return {
    task: nextTask(task, r, u, input.remainingExpected, now),
    stock: changed ? applyStockDelta(stock, stockD, now) : undefined,
    need: needChanged ? applyNeedDelta(need, needD, now) : undefined,
    stockDelta: zeroDelta(stockD),
    needDelta: { delivered: needD.delivered, committed: needD.committed },
  };
}
