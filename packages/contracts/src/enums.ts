export const ROLES = ['COORDINATOR', 'SHELTER', 'VOLUNTEER'] as const;
export type Role = (typeof ROLES)[number];

export const TASK_STATES = [
  'OPEN',
  'CLAIMED',
  'PICKED_UP',
  'PARTIALLY_RECEIVED',
  'DELIVERED',
  'CANCELLED',
] as const;
export type TaskState = (typeof TASK_STATES)[number];

export const PLAN_STATUSES = ['DRAFT', 'APPROVED'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];
export type EffectivePlanStatus = PlanStatus | 'STALE';

export const MOVEMENT_TYPES = [
  'RECEIVE_STOCK',
  'PLAN_APPROVED',
  'PICKUP',
  'RECEIPT',
  'CANCEL',
  'RESOLVE_RETURNED',
  'RESOLVE_LOST',
  'RESOLVE_DELIVERED',
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const RESOLVE_OUTCOMES = ['RETURNED', 'LOST', 'DELIVERED'] as const;
export type ResolveOutcome = (typeof RESOLVE_OUTCOMES)[number];

export const REASON_CODES = [
  'URGENT_FIRST',
  'FAIR_SHARE',
  'LIMITED_STOCK',
  'LOCKED_IN_TRANSIT',
  'NO_ACTIONABLE_NEED',
  'OVER_COMMITTED',
  'NO_STOCK',
  'URGENT_UNMET',
  'NO_ROUTE',
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];
