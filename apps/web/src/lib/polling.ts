'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api/client';
import { clearSession } from './session';

export type PollState<T> = {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  /** Client time of the last successful fetch. Never advanced by a failed request. */
  lastUpdatedAt: string | null;
  /** Explicit re-read after a command or conflict. Never reported as a background change. */
  refresh: () => Promise<void>;
};

type Options<T> = {
  intervalMs?: number;
  enabled?: boolean;
  /**
   * Called after a successful timer/focus/visibility poll that follows an earlier result, with both
   * results. Not called for the first load or for explicit `refresh()` calls.
   */
  onBackgroundUpdate?: (previous: T, next: T) => void;
};

type Origin = 'poll' | 'manual';

const DEFAULT_INTERVAL_MS = 7000;

function toApiError(e: unknown): ApiError {
  return e instanceof ApiError ? e : new ApiError('NETWORK', 0, 'Unexpected error');
}

/**
 * Poll `fetcher` while the tab is visible. Superseded responses are ignored, previous data is kept
 * across errors, and a 401 sends the user back to sign-in. Changing `key` (e.g. the token) restarts polling.
 */
export function usePoll<T>(fetcher: () => Promise<T>, key: string, opts: Options<T> = {}): PollState<T> {
  const { intervalMs = DEFAULT_INTERVAL_MS, enabled = true } = opts;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const counter = useRef(0);
  const latest = useRef<T | null>(null);
  const manualInFlight = useRef(false);
  const router = useRouter();
  const fetcherRef = useRef(fetcher);
  const onUpdateRef = useRef(opts.onBackgroundUpdate);
  useEffect(() => {
    fetcherRef.current = fetcher;
    onUpdateRef.current = opts.onBackgroundUpdate;
  });

  const load = useCallback(async (origin: Origin) => {
    // A poll that overlaps a command's refresh could observe the local change as someone else's.
    if (origin === 'poll' && manualInFlight.current) return;
    const id = ++counter.current;
    if (origin === 'manual') manualInFlight.current = true;
    try {
      const next = await fetcherRef.current();
      if (id !== counter.current) return;
      const previous = latest.current;
      latest.current = next;
      setData(next);
      setError(null);
      setLastUpdatedAt(new Date().toISOString());
      if (origin === 'poll' && previous !== null) onUpdateRef.current?.(previous, next);
    } catch (e) {
      if (id !== counter.current) return;
      const err = toApiError(e);
      if (err.status === 401) {
        clearSession();
        router.replace('/');
        return;
      }
      setError(err);
    } finally {
      if (origin === 'manual') manualInFlight.current = false;
      if (id === counter.current) setLoading(false);
    }
  }, [router]);

  const refresh = useCallback(() => load('manual'), [load]);

  useEffect(() => {
    if (!enabled) return;
    const pollIfVisible = () => {
      if (document.visibilityState === 'visible') void load('poll');
    };
    pollIfVisible();
    const timer = window.setInterval(pollIfVisible, intervalMs);
    document.addEventListener('visibilitychange', pollIfVisible);
    window.addEventListener('focus', pollIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', pollIfVisible);
      window.removeEventListener('focus', pollIfVisible);
    };
  }, [load, intervalMs, enabled, key]);

  return { data, error, loading, lastUpdatedAt, refresh };
}
