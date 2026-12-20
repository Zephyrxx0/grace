import { act, renderHook } from '@testing-library/react';
import type { BoardResponse } from '@grace/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { BOARD_TOAST_ID, useBoardChanges } from './use-board-changes';

vi.mock('sonner', () => ({ toast: vi.fn() }));

const stock = (available: number) => ({ sku: 'blanket', available, reserved: 0, inTransit: 0, delivered: 0, lost: 0, receivedTotal: 80, version: 1 });

function board(available: number, revision: number): BoardResponse {
  return {
    campaign: { id: 'c', name: 'n', state: 'ACTIVE', revision, bundleCapacity: 60, asOf: 't' },
    points: [{ pointId: 'point-north', name: 'N', order: 1, stock: [stock(available)] }],
    shelters: [], summaryBySku: [], plans: { latestDraft: null, latestApproved: null }, tasks: [], activity: [],
  } as unknown as BoardResponse;
}

beforeEach(() => { vi.useFakeTimers(); vi.mocked(toast).mockClear(); });
afterEach(() => vi.useRealTimers());

describe('useBoardChanges', () => {
  it('does nothing when a background poll returns identical data', () => {
    const { result } = renderHook(() => useBoardChanges());
    act(() => result.current.onBackgroundUpdate(board(80, 1), board(80, 1)));
    expect(toast).not.toHaveBeenCalled();
    expect(result.current.changes.stock.size).toBe(0);
  });

  it('flags changed rows and shows one revision toast, then clears the highlight', () => {
    const { result } = renderHook(() => useBoardChanges());
    act(() => result.current.onBackgroundUpdate(board(80, 1), board(60, 2)));
    expect([...result.current.changes.stock]).toEqual(['point-north:blanket']);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(vi.mocked(toast).mock.calls[0]?.[0]).toMatch(/planning version 2/);
    expect(vi.mocked(toast).mock.calls[0]?.[1]).toMatchObject({ id: BOARD_TOAST_ID });
    act(() => { vi.advanceTimersByTime(3000); });
    expect(result.current.changes.stock.size).toBe(0);
  });

  it('highlights a same-revision change without a revision toast', () => {
    const { result } = renderHook(() => useBoardChanges());
    act(() => result.current.onBackgroundUpdate(board(80, 1), board(70, 1)));
    expect(result.current.changes.stock.size).toBe(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it('does not name who made the change', () => {
    const { result } = renderHook(() => useBoardChanges());
    act(() => result.current.onBackgroundUpdate(board(80, 1), board(60, 2)));
    expect(String(vi.mocked(toast).mock.calls[0]?.[0])).not.toMatch(/by (another|coordinator|maya)/i);
  });
});
