import type { ApiMeta } from '@grace/contracts';

/** Server error codes plus two local ones for failures that never reached the server. */
export type ApiErrorCode = string;

export class ApiError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    public readonly status: number,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type ApiResult<T> = { data: T; meta?: ApiMeta };

type Options = { method?: string; body?: unknown; token?: string | null };

const baseUrl = () => (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, '');

function buildInit(opts: Options): RequestInit {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  return {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  };
}

async function parseBody(res: Response): Promise<{ data?: unknown; meta?: ApiMeta; error?: { code: string; message: string; details?: Record<string, unknown> } }> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

/** Typed fetch against the Grace API. Throws ApiError for every failure. */
export async function apiFetch<T>(path: string, opts: Options = {}): Promise<ApiResult<T>> {
  const base = baseUrl();
  if (!base) throw new ApiError('CONFIG', 0, 'NEXT_PUBLIC_API_BASE_URL is not set');
  let res: Response;
  try {
    res = await fetch(base + path, buildInit(opts));
  } catch {
    throw new ApiError('NETWORK', 0, 'Cannot reach the server. Check that the API is running.');
  }
  const body = await parseBody(res);
  if (!res.ok) {
    const e = body.error;
    throw new ApiError(e?.code ?? 'INTERNAL_ERROR', res.status, e?.message ?? 'Request failed', e?.details);
  }
  return { data: body.data as T, meta: body.meta };
}
