import { describe, expect, it } from 'vitest';
import { explainRow, reasonCodesFor, type RowFacts } from '../src';

const base: RowFacts = {
  requested: 70, delivered: 5, committed: 10, actionable: 55, proposed: 20, remainingUnmet: 35,
  urgent: false, groupSize: 2, skuAvailable: 20, stockExhausted: true, urgentFunded: false, unrouted: 0,
};

describe('explanations', () => {
  it('uses the actual numbers in the standard sentence', () => {
    const codes = reasonCodesFor(base);
    expect(codes).toEqual(['FAIR_SHARE', 'LIMITED_STOCK', 'LOCKED_IN_TRANSIT']);
    expect(explainRow(base, codes)).toBe(
      'You requested 70. 5 delivered and 10 committed; 20 proposed; 35 remains unmet. Available stock ran out.',
    );
  });

  it('explains requested = 0', () => {
    const f = { ...base, requested: 0, delivered: 0, committed: 0, actionable: 0, proposed: 0, remainingUnmet: 0 };
    expect(explainRow(f, reasonCodesFor(f))).toBe('Requested 0 — confirmed no current need for this SKU.');
  });

  it('explains over-committed and already-covered needs', () => {
    const over = { ...base, requested: 30, delivered: 35, committed: 0, actionable: 0, proposed: 0, remainingUnmet: 0 };
    expect(reasonCodesFor(over)).toContain('OVER_COMMITTED');
    expect(explainRow(over, reasonCodesFor(over))).toBe(
      'Requested 30 is below delivered 35 + committed 0. No new allocation; coordinator review needed.');
    const covered = { ...over, requested: 40, delivered: 30, committed: 10 };
    expect(reasonCodesFor(covered)).toContain('NO_ACTIONABLE_NEED');
    expect(explainRow(covered, reasonCodesFor(covered))).toBe('Requested 40 is already covered by delivered 30 + committed 10.');
  });

  it('adds cause clauses for no stock and urgent priority, without duplicates', () => {
    const f = { ...base, urgent: true, proposed: 0, remainingUnmet: 55, skuAvailable: 0 };
    const codes = reasonCodesFor(f);
    expect(codes).toEqual(expect.arrayContaining(['NO_STOCK', 'LIMITED_STOCK', 'URGENT_UNMET']));
    const text = explainRow(f, codes);
    expect(text).toContain('No available stock for this SKU.');
    expect(text).toContain('Available stock ran out.');
    expect(text.match(/Urgent needs were funded first\./g)).toHaveLength(1);
  });
});
