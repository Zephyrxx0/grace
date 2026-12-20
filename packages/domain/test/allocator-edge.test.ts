import { describe, expect, it } from 'vitest';
import { proposeAllocation, splitBundles } from '../src';
import { fixtureInput, need, shuffled, stock } from './allocator-fixtures';

const blanketInput = (stocks: ReturnType<typeof stock>[], needs: ReturnType<typeof need>[], extra = {}) =>
  fixtureInput({ stocks, needs, ...extra });
const row = (p: ReturnType<typeof proposeAllocation>, shelterId: string) =>
  p.perShelter.find((r) => r.shelterId === shelterId)!;

describe('urgent handling', () => {
  const p = proposeAllocation(blanketInput(
    [stock('point-north', 'blanket', 80), stock('point-south', 'blanket', 40)],
    [need('shelter-a', 'blanket', 100), need('shelter-b', 'blanket', 100), need('shelter-c', 'blanket', 100, { urgent: true })],
  ));

  it('funds the urgent far shelter first and fair-shares the rest', () => {
    expect([row(p, 'shelter-c').proposed, row(p, 'shelter-a').proposed, row(p, 'shelter-b').proposed]).toEqual([100, 10, 10]);
    expect(row(p, 'shelter-c').reasonCodes).toContain('URGENT_FIRST');
    expect(row(p, 'shelter-c').reasonCodes).not.toContain('URGENT_UNMET');
    expect(row(p, 'shelter-a').reasonCodes).toContain('LIMITED_STOCK');
  });

  it('sources nearest first', () => {
    const c = p.transfers.filter((t) => t.shelterId === 'shelter-c').map((t) => [t.pointId, t.quantity]);
    expect(c).toEqual([['point-south', 40], ['point-north', 60]]);
  });

  it('flags unmet urgent need', () => {
    const q = proposeAllocation(blanketInput(
      [stock('point-north', 'blanket', 30)], [need('shelter-c', 'blanket', 100, { urgent: true }), need('shelter-a', 'blanket', 10)]));
    expect(q.warnings).toContain('URGENT_UNMET:shelter-c:blanket');
    expect(row(q, 'shelter-c').reasonCodes).toContain('URGENT_UNMET');
    expect(row(q, 'shelter-a').proposed).toBe(0);
  });
});

describe('edge cases', () => {
  it('handles zero stock', () => {
    const p = proposeAllocation(fixtureInput({ stocks: [] , skuFilter: 'blanket' }));
    expect(p.transfers).toEqual([]);
    expect(p.bundles).toEqual([]);
    expect(p.warnings).toContain('NO_STOCK:blanket');
    for (const r of p.perShelter) expect(r.reasonCodes).toEqual(expect.arrayContaining(['NO_STOCK', 'LIMITED_STOCK']));
    expect(p.metricsBySku[0]).toMatchObject({ available: 0, proposed: 0, remainingUnmet: 300, proposedMinCoveragePermille: 0 });
  });

  it('omits skus without needs and returns an empty proposal when none', () => {
    const p = proposeAllocation(fixtureInput({ needs: [need('shelter-a', 'jacket', 5)] }));
    expect(p.skus).toEqual(['jacket']);
    expect(proposeAllocation(fixtureInput({ needs: [] })).skus).toEqual([]);
  });

  it('gives null coverage for a sku whose only need is zero', () => {
    const p = proposeAllocation(fixtureInput({ needs: [need('shelter-a', 'jacket', 0)] }));
    expect(p.metricsBySku[0]).toMatchObject({ minCoveragePermille: null, proposedMinCoveragePermille: null });
    expect(p.perShelter[0]?.reasonCodes).toEqual(['NO_ACTIONABLE_NEED']);
    expect(p.perShelter[0]?.explanation).toMatch(/^Requested 0/);
  });

  it('excludes over-committed needs', () => {
    const p = proposeAllocation(fixtureInput({ needs: [need('shelter-a', 'blanket', 30, { delivered: 35, committed: 10 })] }));
    expect(p.transfers).toEqual([]);
    expect(p.perShelter[0]?.reasonCodes).toEqual(expect.arrayContaining(['OVER_COMMITTED', 'LOCKED_IN_TRANSIT']));
    expect(p.perShelter[0]?.explanation).toContain('below delivered 35 + committed 10');
  });

  it('splits bundles by capacity', () => {
    const split = (q: number) => splitBundles([{ pointId: 'p', shelterId: 's', sku: 'k', quantity: q }], 60).map((b) => b.quantity);
    expect(split(100)).toEqual([60, 40]);
    expect(split(120)).toEqual([60, 60]);
    expect(split(61)).toEqual([60, 1]);
  });

  it('rejects plans over 20 bundles', () => {
    const input = blanketInput([stock('point-north', 'blanket', 21)], [need('shelter-a', 'blanket', 21)], { bundleCapacity: 1 });
    expect(() => proposeAllocation(input)).toThrowError(expect.objectContaining({ code: 'PLAN_TOO_LARGE' }));
  });

  it('is deterministic under input shuffling', () => {
    const base = fixtureInput();
    const expected = proposeAllocation(base);
    for (const seed of [1, 2, 3, 4]) {
      const mixed = { ...base, points: shuffled(base.points, seed), shelters: shuffled(base.shelters, seed),
        stocks: shuffled(base.stocks, seed), needs: shuffled(base.needs, seed) };
      expect(proposeAllocation(mixed)).toEqual(expected);
    }
  });

  it('never exceeds stock or actionable need', () => {
    const input = fixtureInput();
    const p = proposeAllocation(input);
    for (const s of input.stocks) {
      const out = p.transfers.filter((t) => t.pointId === s.pointId && t.sku === s.sku).reduce((a, t) => a + t.quantity, 0);
      expect(out).toBeLessThanOrEqual(s.available);
    }
    for (const r of p.perShelter) expect(r.proposed).toBeLessThanOrEqual(r.actionable);
  });

  it('skips missing routes and reduces proposed accordingly', () => {
    const input = fixtureInput({ skuFilter: 'blanket' });
    delete input.distances['point-north']?.['shelter-c'];
    const p = proposeAllocation(input);
    expect(p.warnings).toContain('NO_ROUTE:point-north:shelter-c');
    expect(p.warnings).toContain('NO_ROUTE:blanket:shelter-c');
    const c = row(p, 'shelter-c');
    const sent = p.transfers.filter((t) => t.shelterId === 'shelter-c').reduce((a, t) => a + t.quantity, 0);
    expect(sent).toBe(c.proposed);
    expect(c.proposed).toBe(0);
    expect(c.reasonCodes).toContain('NO_ROUTE');
  });
});
