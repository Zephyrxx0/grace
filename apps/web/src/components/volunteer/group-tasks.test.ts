import { describe, expect, it } from 'vitest';
import { makeTask } from './fixtures';
import { groupTasksByPoint } from './group-tasks';

describe('groupTasksByPoint', () => {
  it('groups by point in first-appearance order, preserving task order', () => {
    const g = groupTasksByPoint([
      makeTask({ taskId: 'a', pointId: 'p2', pointName: 'South' }),
      makeTask({ taskId: 'b', pointId: 'p1' }),
      makeTask({ taskId: 'c', pointId: 'p2', pointName: 'South' }),
    ]);
    expect(g.map((x) => x.pointId)).toEqual(['p2', 'p1']);
    expect(g[0].tasks.map((t) => t.taskId)).toEqual(['a', 'c']);
  });
  it('keeps SKUs separate and sums distances', () => {
    const [g] = groupTasksByPoint([
      makeTask({ taskId: 'a', quantity: 10, distanceKm: 1.1 }),
      makeTask({ taskId: 'b', sku: 'jacket', quantity: 5, distanceKm: 2.2 }),
      makeTask({ taskId: 'c', quantity: 7, distanceKm: 3 }),
    ]);
    expect(g.perSku).toEqual([{ sku: 'blanket', quantity: 17 }, { sku: 'jacket', quantity: 5 }]);
    expect(g.distanceKm).toBe(6.3);
    expect(g.distancesMissing).toBe(false);
  });
  it('excludes null distances and flags them', () => {
    const [g] = groupTasksByPoint([makeTask({ taskId: 'a', distanceKm: 2 }), makeTask({ taskId: 'b', distanceKm: null })]);
    expect(g.distanceKm).toBe(2);
    expect(g.distancesMissing).toBe(true);
  });
  it('has no sum when no distances', () => {
    const [g] = groupTasksByPoint([makeTask({ distanceKm: null })]);
    expect(g.distanceKm).toBeNull();
  });
});
