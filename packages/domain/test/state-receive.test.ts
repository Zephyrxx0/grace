import { describe, expect, it } from 'vitest';
import { applyReceive, assertConservation } from '../src/state';
import { LATER, need, partial, picked, stock } from './state-fixtures';

const code = (fn: () => unknown) => {
  try { fn(); } catch (e) { return (e as { code: string }).code; }
  return 'NO_THROW';
};
const recv = (r: number, flag: boolean, t = picked()) =>
  applyReceive(t, need(), stock(), { receivedQuantity: r, remainingExpected: flag }, LATER);

describe('applyReceive', () => {
  it('35 of 40, nothing more expected', () => {
    const e = recv(35, false);
    expect(e.task).toMatchObject({ state: 'PARTIALLY_RECEIVED', receivedQty: 35, unresolvedQty: 5, remainingExpected: false, receivedAt: LATER, version: 2 });
    expect(e.stock).toMatchObject({ inTransit: 5, delivered: 35, version: 4 });
    expect(e.need).toMatchObject({ delivered: 35, committed: 0, version: 3 });
    expect(e.stockDelta).toMatchObject({ inTransit: -35, delivered: 35 });
    expect(e.needDelta).toEqual({ delivered: 35, committed: -40 });
    assertConservation(e.stock!);
  });
  it('35 of 40, remainder expected', () => {
    const e = recv(35, true);
    expect(e.task).toMatchObject({ remainingExpected: true, unresolvedQty: 5 });
    expect(e.need).toMatchObject({ delivered: 35, committed: 5 });
    expect(e.needDelta).toEqual({ delivered: 35, committed: -35 });
  });
  it('full receipt delivers', () => {
    const e = recv(40, false);
    expect(e.task).toMatchObject({ state: 'DELIVERED', receivedQty: 40, unresolvedQty: 0, remainingExpected: null });
    expect(e.need).toMatchObject({ delivered: 40, committed: 0 });
    expect(e.stock).toMatchObject({ inTransit: 0, delivered: 40 });
    assertConservation(e.stock!);
  });
  it('zero receipt changes no stock or need', () => {
    const e = recv(0, true);
    expect(e.task).toMatchObject({ state: 'PARTIALLY_RECEIVED', unresolvedQty: 40, remainingExpected: true, receivedQty: 0 });
    expect(e.stock).toBeUndefined();
    expect(e.need).toBeUndefined();
  });
  it('second receipt on expected remainder', () => {
    const t = partial({ remainingExpected: true });
    const e = applyReceive(t, need({ delivered: 35, committed: 5 }), stock({ inTransit: 5, delivered: 35 }),
      { receivedQuantity: 5, remainingExpected: false }, LATER);
    expect(e.task).toMatchObject({ state: 'DELIVERED', receivedQty: 40 });
    expect(e.need).toMatchObject({ delivered: 40, committed: 0 });
    assertConservation(e.stock!);
  });
  it('rejects bad states', () => {
    expect(code(() => recv(1, true, partial()))).toBe('INVALID_TRANSITION');
    expect(code(() => recv(1, true, picked({ state: 'CLAIMED' })))).toBe('INVALID_TRANSITION');
    expect(code(() => recv(1, true, picked({ state: 'DELIVERED' })))).toBe('INVALID_TRANSITION');
  });
  it('rejects out-of-range quantities', () => {
    expect(code(() => recv(-1, true))).toBe('INVALID_INPUT');
    expect(code(() => recv(41, true))).toBe('INVALID_INPUT');
    expect(code(() => recv(1.5, true))).toBe('INVALID_INPUT');
  });
  it('rejects when committed would go negative', () => {
    const run = () => applyReceive(picked(), need({ committed: 10 }), stock(), { receivedQuantity: 40, remainingExpected: true }, LATER);
    expect(code(run)).toBe('INSUFFICIENT_STOCK');
  });
  it('rejects when inTransit would go negative', () => {
    const run = () => applyReceive(picked(), need(), stock({ inTransit: 10, receivedTotal: 70 }), { receivedQuantity: 40, remainingExpected: true }, LATER);
    expect(code(run)).toBe('INSUFFICIENT_STOCK');
  });
});
