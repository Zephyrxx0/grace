import type { TaskState } from '../enums';

export type TaskView = {
  taskId: string;
  planId: string;
  index: number;
  pointId: string;
  pointName: string;
  shelterId: string;
  shelterName: string;
  sku: string;
  quantity: number;
  state: TaskState;
  claimedBy?: string;
  claimedByName?: string | null;
  claimedAt?: string;
  pickedUpAt?: string;
  receivedQty: number;
  unresolvedQty: number;
  remainingExpected?: boolean | null;
  receivedAt?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
  resolvedAt?: string;
  version: number;
  updatedAt: string;
};

export type VolunteerTaskView = TaskView & { distanceKm: number | null };
