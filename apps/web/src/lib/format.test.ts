import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDeltas, formatPermille, formatRelativeTime, formatTime, ROLE_LABEL } from '@/lib/format';

describe('format', () => {
  it('formatPermille', () => {
    expect(formatPermille(null)).toBe('—');
    expect(formatPermille(400)).toBe('40%');
    expect(formatPermille(1000)).toBe('100%');
    expect(formatPermille(333)).toBe('33%');
  });

  it('formatDeltas lists non-zero buckets', () => {
    expect(formatDeltas({ available: 40, reserved: -40, inTransit: 0, delivered: 0, lost: 0 })).toBe(
      'available +40 · reserved −40',
    );
  });

  it('formatTime returns HH:MM:SS', () => {
    expect(formatTime('2025-01-01T10:20:30Z')).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });

  it('formatRelativeTime buckets', () => {
    const now = Date.parse('2025-01-01T12:00:00Z');
    const ago = (s: number) => formatRelativeTime(new Date(now - s * 1000).toISOString(), now);
    expect(ago(0)).toBe('just now');
    expect(ago(4)).toBe('just now');
    expect(ago(5)).toBe('5s ago');
    expect(ago(59)).toBe('59s ago');
    expect(ago(60)).toBe('1m ago');
    expect(ago(3599)).toBe('59m ago');
    expect(ago(3600)).toBe('1h ago');
    expect(ago(100000)).toBe('27h ago');
    expect(ago(-3)).toBe('just now');
    expect(ago(-3600)).toBe('just now');
    expect(formatRelativeTime('nope', now)).toBe('—');
  });

  it('formatDateTime is localized and handles invalid input', () => {
    expect(formatDateTime('2025-01-01T10:20:30Z')).toBe(new Date('2025-01-01T10:20:30Z').toLocaleString());
    expect(formatDateTime('nope')).toBe('—');
  });

  it('ROLE_LABEL names every role', () => {
    expect(ROLE_LABEL).toEqual({ COORDINATOR: 'Coordinator', SHELTER: 'Shelter operator', VOLUNTEER: 'Volunteer' });
  });
});
