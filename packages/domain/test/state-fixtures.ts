import type { NeedRecord, StockRecord, TaskRecord } from '../src/state';

export const NOW = '2025-01-01T10:00:00.000Z';
export const LATER = '2025-01-01T11:00:00.000Z';

export const task = (over: Partial<TaskRecord> = {}): TaskRecord => ({
  taskId: 't1', planId: 'p1', index: 0, pointId: 'pt1', shelterId: 's1', sku: 'WATER',
  quantity: 40, state: 'OPEN', receivedQty: 0, unresolvedQty: 0, remainingExpected: null,
  version: 1, updatedAt: NOW, ...over,
});

export const stock = (over: Partial<StockRecord> = {}): StockRecord => ({
  available: 60, reserved: 0, inTransit: 40, delivered: 0, lost: 0,
  receivedTotal: 100, version: 3, updatedAt: NOW, ...over,
});

export const need = (over: Partial<NeedRecord> = {}): NeedRecord => ({
  requested: 100, delivered: 0, committed: 40, urgent: false, version: 2, updatedAt: NOW, ...over,
});

export const picked = (over: Partial<TaskRecord> = {}) => task({ state: 'PICKED_UP', claimedBy: 'v1', ...over });
export const partial = (over: Partial<TaskRecord> = {}) =>
  task({ state: 'PARTIALLY_RECEIVED', receivedQty: 35, unresolvedQty: 5, remainingExpected: false, ...over });
