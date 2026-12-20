import type { TaskView } from '@grace/contracts';
import { describe, expect, it } from 'vitest';
import { filterTasks, sortTasks } from './task-filters';

const mk = (o: Partial<TaskView>): TaskView => ({
  taskId: 't1', planId: 'p', index: 1, pointId: 'p1', pointName: 'North', shelterId: 's1', shelterName: 'Oak', sku: 'blanket',
  quantity: 40, state: 'OPEN', receivedQty: 0, unresolvedQty: 0, version: 1, updatedAt: '2025-01-01T10:00:00.000Z', ...o,
});
const list = [
  mk({ taskId: 'a', index: 1, quantity: 9, sku: 'jacket', pointName: 'South', shelterName: 'Oak', updatedAt: '2025-01-01T09:00:00.000Z' }),
  mk({ taskId: 'b', index: 2, quantity: 100, state: 'CLAIMED', pointName: 'North', shelterName: 'Pine', updatedAt: '2025-01-01T11:00:00.000Z' }),
  mk({ taskId: 'c', index: 3, quantity: 40, state: 'CLAIMED', shelterId: 's2', pointName: 'North', shelterName: 'Elm' }),
];
const ids = (l: TaskView[]) => l.map((t) => t.taskId);
const names = { point: (id: string) => `P-${id}`, shelter: (id: string) => `S-${id}` };

describe('filterTasks', () => {
  it('returns everything by default, as a new array', () => {
    const out = filterTasks(list);
    expect(ids(out)).toEqual(['a', 'b', 'c']);
    expect(out).not.toBe(list);
  });
  it('combines state, shelter and sku', () => {
    expect(ids(filterTasks(list, { state: 'CLAIMED' }))).toEqual(['b', 'c']);
    expect(ids(filterTasks(list, { state: 'CLAIMED', shelterId: 's2' }))).toEqual(['c']);
    expect(ids(filterTasks(list, { state: 'CLAIMED', sku: 'jacket' }))).toEqual([]);
  });
});

describe('sortTasks', () => {
  it('sorts by bundle index by default without mutating', () => {
    const shuffled = [list[2], list[0], list[1]];
    expect(ids(sortTasks(shuffled))).toEqual(['a', 'b', 'c']);
    expect(ids(shuffled)).toEqual(['c', 'a', 'b']);
  });
  it('sorts quantity numerically, descending', () => {
    expect(ids(sortTasks(list, 'quantity'))).toEqual(['b', 'c', 'a']);
  });
  it('sorts by updatedAt descending with index tie-break', () => {
    expect(ids(sortTasks(list, 'updated'))).toEqual(['b', 'c', 'a']);
  });
  it('sorts by point then shelter name using the names fn', () => {
    expect(ids(sortTasks(list, 'route', names))).toEqual(['a', 'b', 'c']);
    const rows = [mk({ taskId: 'x', index: 1, pointId: 'b' }), mk({ taskId: 'y', index: 2, pointId: 'a', shelterId: 's9' }), mk({ taskId: 'z', index: 3, pointId: 'a', shelterId: 's1' })];
    expect(ids(sortTasks(rows, 'route', names))).toEqual(['z', 'y', 'x']);
  });
  it('breaks full ties by index then taskId', () => {
    const ties = [mk({ taskId: 'z', index: 2 }), mk({ taskId: 'b', index: 1 }), mk({ taskId: 'a', index: 1 })];
    expect(ids(sortTasks(ties, 'quantity'))).toEqual(['a', 'b', 'z']);
  });
});
