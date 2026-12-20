import type { ZodType } from 'zod';
import { AppError } from './errors';

/** Strip query, collapse duplicate slashes and drop a trailing slash. */
export function normalizePath(path: string): string {
  const bare = path.split('?')[0] ?? '';
  const collapsed = bare.replace(/\/{2,}/g, '/');
  return collapsed.length > 1 ? collapsed.replace(/\/$/, '') : collapsed || '/';
}

/** Parse and validate a JSON body. Never echoes the body back. */
export function parseBody<T>(rawBody: string | undefined, schema: ZodType<T>): T {
  if (!rawBody || rawBody.trim() === '') throw new AppError('INVALID_INPUT', 'Request body is required');
  let value: unknown;
  try {
    value = JSON.parse(rawBody);
  } catch {
    throw new AppError('INVALID_INPUT', 'Invalid JSON');
  }
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  throw new AppError('INVALID_INPUT', issue?.message ?? 'Invalid request', {
    path: (issue?.path ?? []).join('.'),
  });
}
