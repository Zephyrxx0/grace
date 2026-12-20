import type { ErrorCode } from '@grace/contracts';
import { DomainError } from '@grace/domain';
import { AppError } from './errors';

export type HttpRequest = {
  method: string;
  path: string;
  query: Record<string, string | undefined>;
  headers: Record<string, string | undefined>;
  rawBody?: string;
};

export type HttpResponse = {
  statusCode: number;
  headers: Record<string, string>;
  body?: string;
};

export const STATUS_BY_CODE: Record<ErrorCode, number> = {
  INVALID_INPUT: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  STALE_PLAN: 409,
  TASK_ALREADY_CLAIMED: 409,
  INVALID_TRANSITION: 409,
  VERSION_CONFLICT: 409,
  INSUFFICIENT_STOCK: 409,
  DUPLICATE_REQUEST: 409,
  OVER_COMMITTED: 409,
  PLAN_TOO_LARGE: 422,
  EMPTY_PLAN: 422,
  INTERNAL_ERROR: 500,
};

const JSON_HEADERS = { 'content-type': 'application/json' };

export const json = (statusCode: number, payload: unknown): HttpResponse => ({
  statusCode,
  headers: JSON_HEADERS,
  body: JSON.stringify(payload),
});

export const noContent = (): HttpResponse => ({ statusCode: 204, headers: {} });

/** Success envelope for authenticated routes: `{data, meta: {asOf, revision}}`. */
export function ok(
  data: unknown,
  meta: { revision: number; asOf: string },
  statusCode = 200,
): HttpResponse {
  return json(statusCode, { data, meta: { asOf: meta.asOf, revision: meta.revision } });
}

export type LogFn = (entry: Record<string, unknown>) => void;

/** Map any thrown value to an error envelope. Unexpected errors are logged without request data. */
export function errorResponse(err: unknown, log: LogFn): HttpResponse {
  if (err instanceof AppError || err instanceof DomainError) {
    const error = { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) };
    return json(STATUS_BY_CODE[err.code], { error });
  }
  const e = err instanceof Error ? err : new Error(String(err));
  log({ level: 'error', message: e.message, stack: e.stack });
  return json(500, { error: { code: 'INTERNAL_ERROR', message: 'Unexpected error' } });
}
