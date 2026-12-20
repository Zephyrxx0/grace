import { describe, expect, it } from 'vitest';
import { actionable, coveragePermille, isOverCommitted, summarizeSkus } from '../src';

describe('need math', () => {
  it('computes actionable and over-commitment', () => {
    const n = { requested: 100, delivered: 35, committed: 0 };
    expect(actionable(n)).toBe(65);
    expect(isOverCommitted(n)).toBe(false);
    const over = { requested: 30, delivered: 35, committed: 0 };
    expect(actionable(over)).toBe(0);
    expect(isOverCommitted(over)).toBe(true);
  });

  it('computes coverage permille', () => {
    expect(coveragePermille(35, 100)).toBe(350);
    expect(coveragePermille(0, 0)).toBeNull();
    expect(coveragePermille(50, 40)).toBe(1000);
    expect(coveragePermille(1, 3)).toBe(333);
  });

  it('summarizes skus', () => {
    const stocks = [
      { sku: 'blanket', available: 80, reserved: 1, inTransit: 2, delivered: 3, lost: 4 },
      { sku: 'blanket', available: 40, reserved: 0, inTransit: 0, delivered: 0, lost: 0 },
    ];
    const needs = [
      { sku: 'blanket', requested: 100, delivered: 0, committed: 0, urgent: true },
      { sku: 'blanket', requested: 100, delivered: 50, committed: 10, urgent: false },
      { sku: 'blanket', requested: 0, delivered: 0, committed: 0, urgent: false },
    ];
    expect(summarizeSkus(stocks, needs, ['blanket'])).toEqual([
      {
        sku: 'blanket',
        available: 120, reserved: 1, inTransit: 2, delivered: 3, lost: 4,
        requested: 200, committed: 10, actionable: 140, urgentActionable: 100,
        minCoveragePermille: 0,
      },
    ]);
  });

  it('reports null min coverage when no need requests anything', () => {
    const needs = [{ sku: 'jacket', requested: 0, delivered: 0, committed: 0, urgent: false }];
    expect(summarizeSkus([], needs, ['jacket'])[0]?.minCoveragePermille).toBeNull();
  });
});
