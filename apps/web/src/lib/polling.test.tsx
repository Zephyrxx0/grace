import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api/client';
import { usePoll } from './polling';

// Next's router object is stable across renders; the mock must be too or the poll effect restarts.
const router = { replace: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const tick = (ms = 7000) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2025-01-01T10:00:00.000Z'));
});
afterEach(() => vi.useRealTimers());

describe('usePoll', () => {
  it('loads once on mount without reporting a background update', async () => {
    const onBackgroundUpdate = vi.fn();
    const { result } = renderHook(() => usePoll(async () => 1, 'k', { onBackgroundUpdate }));
    await flush();
    expect(result.current.data).toBe(1);
    expect(result.current.loading).toBe(false);
    expect(onBackgroundUpdate).not.toHaveBeenCalled();
  });

  it('reports the previous and next result when a later background poll succeeds', async () => {
    let n = 0;
    const onBackgroundUpdate = vi.fn();
    renderHook(() => usePoll(async () => ++n, 'k', { onBackgroundUpdate }));
    await flush();
    await tick();
    expect(onBackgroundUpdate).toHaveBeenCalledWith(1, 2);
  });

  it('does not report an explicit refresh as a background update', async () => {
    let n = 0;
    const onBackgroundUpdate = vi.fn();
    const { result } = renderHook(() => usePoll(async () => ++n, 'k', { onBackgroundUpdate }));
    await flush();
    await act(async () => { await result.current.refresh(); });
    expect(result.current.data).toBe(2);
    expect(onBackgroundUpdate).not.toHaveBeenCalled();
    await tick();
    // The next background poll compares against the refreshed data, not the older one.
    expect(onBackgroundUpdate).toHaveBeenCalledWith(2, 3);
  });

  it('keeps data and the last success time when a poll fails', async () => {
    let fail = false;
    const { result } = renderHook(() =>
      usePoll(async () => { if (fail) throw new ApiError('NETWORK', 0, 'down'); return 'ok'; }, 'k'));
    await flush();
    const first = result.current.lastUpdatedAt;
    expect(first).toBe('2025-01-01T10:00:00.000Z');
    fail = true;
    await tick();
    expect(result.current.error?.code).toBe('NETWORK');
    expect(result.current.data).toBe('ok');
    expect(result.current.lastUpdatedAt).toBe(first);
  });

  it('removes its timer and listeners on unmount', async () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const { unmount } = renderHook(() => usePoll(async () => 1, 'k'));
    await flush();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(remove).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
  });

  it('does not poll while the tab is hidden', async () => {
    const fetcher = vi.fn(async () => 1);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    renderHook(() => usePoll(fetcher, 'k'));
    await tick(30000);
    expect(fetcher).not.toHaveBeenCalled();
    visibility.mockRestore();
  });
});
