import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveFreshness } from './live-freshness';

const T0 = Date.parse('2025-01-01T12:00:00Z');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe('LiveFreshness', () => {
  it('shows Connecting… without a timestamp', () => {
    render(<LiveFreshness updatedAt={null} />);
    expect(screen.getByText('Connecting…')).toBeTruthy();
  });

  it('renders a <time> and advances with the clock', () => {
    const iso = new Date(T0).toISOString();
    const { container } = render(<LiveFreshness updatedAt={iso} />);
    expect(screen.getByText('Live · updated just now')).toBeTruthy();
    expect(container.querySelector('time')?.getAttribute('datetime')).toBe(iso);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.getByText('Live · updated 5s ago')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(55000); });
    expect(screen.getByText('Live · updated 1m ago')).toBeTruthy();
  });

  it('resets to just now when updatedAt changes', () => {
    const { rerender } = render(<LiveFreshness updatedAt={new Date(T0).toISOString()} />);
    act(() => { vi.advanceTimersByTime(30000); });
    rerender(<LiveFreshness updatedAt={new Date(T0 + 30000).toISOString()} />);
    expect(screen.getByText('Live · updated just now')).toBeTruthy();
  });

  it('clears its interval on unmount', () => {
    const { unmount } = render(<LiveFreshness updatedAt={new Date(T0).toISOString()} />);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
