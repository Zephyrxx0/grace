import { ApiError } from './api/client';

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

/** A message safe to show to users: server messages as-is, anything else generic. */
export function messageOf(e: unknown): string {
  if (isApiError(e)) return e.message;
  return e instanceof Error ? e.message : 'Something went wrong';
}

const numberDetail = (e: ApiError, key: string): number | undefined => {
  const v = e.details?.[key];
  return typeof v === 'number' ? v : undefined;
};

/** `details.currentRevision` from a STALE_PLAN error, when present. */
export const currentRevisionOf = (e: ApiError) => numberDetail(e, 'currentRevision');
