import { describe, expect, it } from 'vitest';
import { applyCancel, applyResolve, assertConservation } from '../src/state';
import { LATER, need, partial, picked, stock, task } from './state-fixtures';

const coord = { sub: 'c1', role: 'COORDINATOR' as const };
const vol = { sub: 'v1', role: 'VOLUNTEER' as const };
const code = (fn: () => unknown) => {
  try { fn(); } catch (e) { return (e as { code: string }).code; }
  return 'NO_THROW';
};
const reserved = () => stock({ available: 60, reserved: 40, inTransit: 0 });

describe('applyCancel', () => {
  it.each(['OPEN', 'CLAIMED'] as const)('cancels %s', (state) => {
    const e = applyCancel(task({ state }), reserved(), need(), coord, LATER, 'duplicate');
    expect(e.task).toMatchObject({ state: 'CANCELLED', cancelledAt: LATER, cancelledBy: 'c1', cancelReason: 'duplicate', version: 2 });
    expect(e.stock).toMatchObject({ available: 100, reserved: 0 });
    expect(e.need).toMatchObject({ committed: 0, delivered: 0 });
    expect(e.needDelta).toEqual({ delivered: 0, committed: -40 });
    assertConservation(e.stock!);
  });
  it('rejects non-coordinator', () => {
    expect(code(() => applyCancel(task(), reserved(), need(), vol, LATER, 'x'))).toBe('FORBIDDEN');
  });
  it.each(['PICKED_UP', 'PARTIALLY_RECEIVED', 'DELIVERED', 'CANCELLED'] as const)('rejects %s', (state) => {
    expect(code(() => applyCancel(task({ state }), reserved(), need(), coord, LATER, 'x'))).toBe('INVALID_TRANSITION');
  });
});

describe('applyResolve', () => {
  const s = () => stock({ available: 60, inTransit: 5, delivered: 35 });
  const n = () => need({ delivered: 35, committed: 0 });
  const run = (o: 'RETURNED' | 'LOST' | 'DELIVERED') => applyResolve(partial(), s(), n(), coord, o, LATER);

  it('RETURNED', () => {
    const e = run('RETURNED');
    expect(e.task).toMatchObject({ state: 'PARTIALLY_RECEIVED', unresolvedQty: 0, remainingExpected: null, resolvedAt: LATER, version: 2 });
    expect(e.stock).toMatchObject({ inTransit: 0, available: 65, delivered: 35, lost: 0 });
    expect(e.need).toBeUndefined();
    assertConservation(e.stock!);
  });
  it('LOST', () => {
    const e = run('LOST');
    expect(e.stock).toMatchObject({ inTransit: 0, lost: 5, available: 60 });
    expect(e.need).toBeUndefined();
    assertConservation(e.stock!);
  });
  it('DELIVERED', () => {
    const e = run('DELIVERED');
    expect(e.stock).toMatchObject({ inTransit: 0, delivered: 40 });
    expect(e.need).toMatchObject({ delivered: 40, committed: 0, version: 3 });
    expect(e.needDelta).toEqual({ delivered: 5, committed: 0 });
    assertConservation(e.stock!);
  });
  it('rejects non-coordinator', () => {
    expect(code(() => applyResolve(partial(), s(), n(), vol, 'LOST', LATER))).toBe('FORBIDDEN');
  });
  it('rejects invalid states', () => {
    const bad = [partial({ remainingExpected: true }), partial({ unresolvedQty: 0 }), picked(), task({ state: 'DELIVERED' })];
    for (const t of bad) expect(code(() => applyResolve(t, s(), n(), coord, 'LOST', LATER))).toBe('INVALID_TRANSITION');
  });
});
