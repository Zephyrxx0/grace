'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api/client';
import { clearSession } from './session';

export type PollState<T> = {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  lastUpdatedAt: string | null;
  refresh: () => Promise<void>;
};

type Options = { intervalMs?: number; enabled?: boolean };

const DEFAULT_INTERVAL_MS = 7000;

function toApiError(e: unknown): ApiError {
  return e instanceof ApiError ? e : new ApiError('NETWORK', 0, 'Unexpected error');
}

/**
 * Poll `fetcher` while the tab is visible. Superseded responses are ignored, previous data is kept
 * across errors, and a 401 sends the user back to sign-in.
 */
export function usePoll<T>(fetcher: () => Promise<T>, deps: unknown[], opts: Options = {}): PollState<T> {
  const { intervalMs = DEFAULT_INTERVAL_MS, enabled = true } = opts;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const counter = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const refresh = useCallback(async () => {
    const id = ++counter.current;
    try {
      const next = await fetcherRef.current();
      if (id !== counter.current) return;
      setData(next);
      setError(null);
      setLastUpdatedAt(new Date().toISOString());
    } catch (e) {
      if (id !== counter.current) return;
      const err = toApiError(e);
      if (err.status === 401) {
        clearSession();
        window.location.assign('/');
        return;
      }
      setError(err);
    } finally {
      if (id === counter.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    if (!enabled) return;
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    refreshIfVisible();
    const timer = window.setInterval(refreshIfVisible, intervalMs);
    document.addEventListener('visibilitychange', refreshIfVisible);
    window.addEventListener('focus', refreshIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfVisible);
      window.removeEventListener('focus', refreshIfVisible);
    };
  }, [refresh, intervalMs, enabled]);

  return { data, error, loading, lastUpdatedAt, refresh };
}
