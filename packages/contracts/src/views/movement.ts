import type { MovementType, Role } from '../enums';
import type { StockBuckets } from '../fixture/stock';

export type MovementView = {
  movementId: string;
  type: MovementType;
  pointId: string;
  pointName?: string;
  shelterId?: string;
  shelterName?: string;
  taskId?: string;
  planId?: string;
  sku: string;
  quantity: number;
  bucketDeltas: StockBuckets;
  actorId: string;
  actorRole: Role;
  actorName: string;
  occurredAt: string;
  requestId?: string;
  note?: string;
};
