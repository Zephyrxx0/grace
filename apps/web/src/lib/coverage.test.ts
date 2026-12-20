import { describe, expect, it } from 'vitest';
import { needCoverage } from './coverage';

describe('needCoverage', () => {
  it('returns none for zero or negative requests', () => {
    expect(needCoverage({ requested: 0, delivered: 5, committed: 5 })).toEqual({ kind: 'none' });
    expect(needCoverage({ requested: -3, delivered: 0, committed: 0 })).toEqual({ kind: 'none' });
  });
  it('computes partial coverage with floor', () => {
    expect(needCoverage({ requested: 30, delivered: 5, committed: 10 })).toEqual({ kind: 'ok', covered: 15, requested: 30, percent: 50, over: false });
    expect(needCoverage({ requested: 3, delivered: 1, committed: 0 })).toMatchObject({ percent: 33 });
  });
  it('is complete at exactly requested', () => {
    expect(needCoverage({ requested: 10, delivered: 4, committed: 6 })).toMatchObject({ percent: 100, over: false });
  });
  it('caps percent when over-committed but keeps covered truthful', () => {
    expect(needCoverage({ requested: 10, delivered: 4, committed: 12 })).toEqual({ kind: 'ok', covered: 16, requested: 10, percent: 100, over: true });
  });
  it('guards garbage input', () => {
    expect(needCoverage({ requested: NaN, delivered: 1, committed: 1 })).toEqual({ kind: 'none' });
    expect(needCoverage({ requested: 10, delivered: -5, committed: NaN })).toMatchObject({ covered: 0, percent: 0 });
  });
});
