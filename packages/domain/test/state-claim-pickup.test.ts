import { describe, expect, it } from 'vitest';
import { DomainError } from '../src/errors';
import { applyClaim, applyPickup, applyStockDelta, assertCanClaim, assertConservation } from '../src/state';
import { LATER, NOW, stock, task } from './state-fixtures';

const vol = { sub: 'v1', role: 'VOLUNTEER' as const };
const coord = { sub: 'c1', role: 'COORDINATOR' as const };
const code = (fn: () => unknown) => {
  try { fn(); } catch (e) { return (e as DomainError).code; }
  return 'NO_THROW';
};

describe('stock helpers', () => {
  it('applies delta with version bump', () => {
    const s = applyStockDelta(stock(), { available: -10, reserved: 10 }, LATER);
    expect(s).toMatchObject({ available: 50, reserved: 10, version: 4, updatedAt: LATER });
    assertConservation(s);
  });
  it('rejects negative bucket and does not mutate', () => {
    const s = stock();
    expect(code(() => applyStockDelta(s, { available: -61 }, NOW))).toBe('INSUFFICIENT_STOCK');
    expect(s.available).toBe(60);
  });
  it('conservation detects violations', () => {
    expect(code(() => assertConservation(stock({ receivedTotal: 99 })))).toBe('INTERNAL_ERROR');
    expect(code(() => assertConservation(stock({ available: -1, receivedTotal: 39 })))).toBe('INTERNAL_ERROR');
  });
});

describe('applyClaim', () => {
  it('claims an open task', () => {
    const t = task();
    const e = applyClaim(t, vol, LATER);
    expect(e.task).toMatchObject({ state: 'CLAIMED', claimedBy: 'v1', claimedAt: LATER, version: 2, updatedAt: LATER });
    expect(e.stock).toBeUndefined();
    expect(e.need).toBeUndefined();
    expect(e.stockDelta).toEqual({ available: 0, reserved: 0, inTransit: 0, delivered: 0, lost: 0 });
    expect(t.state).toBe('OPEN');
  });
  it('rejects non-volunteer', () => {
    expect(code(() => applyClaim(task(), coord, NOW))).toBe('FORBIDDEN');
  });
  it.each(['CLAIMED', 'PICKED_UP', 'PARTIALLY_RECEIVED', 'DELIVERED'] as const)('already claimed in %s', (state) => {
    expect(code(() => assertCanClaim(task({ state })))).toBe('TASK_ALREADY_CLAIMED');
  });
  it('rejects cancelled', () => {
    expect(code(() => applyClaim(task({ state: 'CANCELLED' }), vol, NOW))).toBe('INVALID_TRANSITION');
  });
});

describe('applyPickup', () => {
  const claimed = () => task({ state: 'CLAIMED', claimedBy: 'v1' });
  const s = () => stock({ available: 60, reserved: 40, inTransit: 0 });
  it('moves reserved to inTransit', () => {
    const e = applyPickup(claimed(), s(), vol, LATER);
    expect(e.task).toMatchObject({ state: 'PICKED_UP', pickedUpAt: LATER, version: 2 });
    expect(e.stock).toMatchObject({ reserved: 0, inTransit: 40, version: 4 });
    expect(e.stockDelta).toMatchObject({ reserved: -40, inTransit: 40 });
    assertConservation(e.stock!);
  });
  it('rejects wrong state', () => {
    expect(code(() => applyPickup(task(), s(), vol, NOW))).toBe('INVALID_TRANSITION');
  });
  it('rejects non-claimant', () => {
    expect(code(() => applyPickup(claimed(), s(), { sub: 'v2', role: 'VOLUNTEER' }, NOW))).toBe('FORBIDDEN');
  });
});
