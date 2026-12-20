import type { Role, StockBuckets, TaskState } from '@grace/contracts';

export type ActorRef = { sub: string; role: Role };

export type TaskRecord = {
  taskId: string;
  planId: string;
  index: number;
  pointId: string;
  shelterId: string;
  sku: string;
  quantity: number;
  state: TaskState;
  claimedBy?: string;
  claimedAt?: string;
  pickedUpAt?: string;
  receivedQty: number;
  unresolvedQty: number;
  remainingExpected: boolean | null;
  receivedAt?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
  resolvedAt?: string;
  version: number;
  updatedAt: string;
};

export type StockRecord = StockBuckets & {
  receivedTotal: number;
  version: number;
  updatedAt: string;
};

export type NeedRecord = {
  requested: number;
  delivered: number;
  committed: number;
  urgent: boolean;
  version: number;
  updatedAt: string;
};

export type StockDelta = Partial<StockBuckets>;
export type NeedDelta = { delivered?: number; committed?: number };

export type Effect = {
  task: TaskRecord;
  stock?: StockRecord;
  need?: NeedRecord;
  stockDelta: StockBuckets;
  needDelta: { delivered: number; committed: number };
};

export type ReceiveInput = { receivedQuantity: number; remainingExpected: boolean };
