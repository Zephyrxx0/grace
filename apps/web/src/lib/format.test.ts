import { describe, expect, it } from 'vitest';
import { formatDeltas, formatPermille, formatTime } from '@/lib/format';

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
});
