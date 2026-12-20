export const ERROR_CODES = [
  'INVALID_INPUT',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'STALE_PLAN',
  'TASK_ALREADY_CLAIMED',
  'INVALID_TRANSITION',
  'VERSION_CONFLICT',
  'INSUFFICIENT_STOCK',
  'DUPLICATE_REQUEST',
  'OVER_COMMITTED',
  'PLAN_TOO_LARGE',
  'EMPTY_PLAN',
  'INTERNAL_ERROR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type AppErrorShape = {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
};
