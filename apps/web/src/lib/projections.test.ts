import { describe, expect, it } from 'vitest';
import { projectNeedEdit, projectReceipt } from './projections';

const need = { requested: 100, delivered: 0, committed: 40 };
const task = { quantity: 40, receivedQty: 0 };

describe('projectNeedEdit', () => {
  it('lower request', () => expect(projectNeedEdit({ requested: 100, delivered: 0, committed: 0 }, 80))
    .toEqual({ currentActionable: 100, projectedActionable: 80, overCommitted: false }));
  it('equal request', () => expect(projectNeedEdit(need, 100)).toEqual({ currentActionable: 60, projectedActionable: 60, overCommitted: false }));
  it('higher request', () => expect(projectNeedEdit(need, 150).projectedActionable).toBe(110));
  it('zero request', () => expect(projectNeedEdit(need, 0)).toEqual({ currentActionable: 60, projectedActionable: 0, overCommitted: true }));
  it('over-commit with committed', () => expect(projectNeedEdit(need, 30)).toMatchObject({ projectedActionable: 0, overCommitted: true }));
  it('delivered-only over-commit', () => expect(projectNeedEdit({ requested: 50, delivered: 30, committed: 0 }, 20))
    .toMatchObject({ projectedActionable: 0, overCommitted: true }));
  it('exactly met is not over-committed', () => expect(projectNeedEdit(need, 40).overCommitted).toBe(false));
  it('clamps current actionable at zero', () => expect(projectNeedEdit({ requested: 10, delivered: 8, committed: 5 }, 10).currentActionable).toBe(0));
});

describe('projectReceipt', () => {
  it('35/40 Yes keeps remainder committed', () => expect(projectReceipt(task, need, 35, true)).toEqual({
    delivered: 35, unresolvedAfter: 0, stillExpected: 5, committedReleased: 35, projectedActionable: 60, currentActionable: 60 }));
  it('35/40 No releases all and reopens', () => expect(projectReceipt(task, need, 35, false)).toEqual({
    delivered: 35, unresolvedAfter: 5, stillExpected: 0, committedReleased: 40, projectedActionable: 65, currentActionable: 60 }));
  it.each([true, false])('40/40 (expected=%s)', (yes) => expect(projectReceipt(task, need, 40, yes)).toMatchObject({
    unresolvedAfter: 0, stillExpected: 0, committedReleased: 40, projectedActionable: 60 }));
  it('0 received Yes', () => expect(projectReceipt(task, need, 0, true)).toMatchObject({
    delivered: 0, stillExpected: 40, committedReleased: 0, projectedActionable: 60 }));
  it('0 received No', () => expect(projectReceipt(task, need, 0, false)).toMatchObject({
    unresolvedAfter: 40, committedReleased: 40, projectedActionable: 100 }));
  it('prior partial task uses outstanding', () => {
    const t = { quantity: 40, receivedQty: 20 };
    const n = { requested: 100, delivered: 20, committed: 20 };
    expect(projectReceipt(t, n, 15, true)).toMatchObject({ stillExpected: 5, committedReleased: 15, projectedActionable: 60 });
    expect(projectReceipt(t, n, 15, false)).toMatchObject({ unresolvedAfter: 5, committedReleased: 20, projectedActionable: 65 });
    expect(projectReceipt(t, n, 21, true)).toBeNull();
  });
  it.each([-1, 41, 1.5, NaN])('invalid %s → null', (v) => expect(projectReceipt(task, need, v, true)).toBeNull());
  it('never shows negative committed effect', () => {
    const r = projectReceipt(task, { requested: 100, delivered: 0, committed: 10 }, 35, true)!;
    expect(r.projectedActionable).toBe(65);
  });
});
