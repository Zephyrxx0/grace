import type { BoardResponse } from '@grace/contracts';
import { describe, expect, it } from 'vitest';
import { diffBoard, diffShelter, hasAnyChange, hasRowChanges } from './poll-change';

const stock = (available: number) => ({ sku: 'blanket', available, reserved: 0, inTransit: 0, delivered: 0, lost: 0, receivedTotal: 80, version: 1 });
const need = (requested: number) => ({ needId: 'shelter-a__blanket', shelterId: 'shelter-a', sku: 'blanket', requested, delivered: 0, committed: 0, actionable: requested, urgent: false, overCommitted: false, version: 1, updatedAt: 't' });
const task = (state: string, version = 1) => ({ taskId: 'task-1', state, version, receivedQty: 0, unresolvedQty: 0 });
const move = (id: string) => ({ movementId: id });

function board(over: { available?: number; requested?: number; taskState?: string; revision?: number; moves?: string[] } = {}): BoardResponse {
  return {
    campaign: { id: 'c', name: 'n', state: 'ACTIVE', revision: over.revision ?? 1, bundleCapacity: 60, asOf: 't' },
    points: [{ pointId: 'point-north', name: 'N', order: 1, stock: [stock(over.available ?? 80)] }],
    shelters: [{ shelterId: 'shelter-a', name: 'A', order: 1, needs: [need(over.requested ?? 100)] }],
    summaryBySku: [],
    plans: { latestDraft: null, latestApproved: null },
    tasks: over.taskState ? [task(over.taskState) as never] : [],
    activity: (over.moves ?? ['m1']).map(move) as never,
  } as BoardResponse;
}

describe('diffBoard', () => {
  it('reports nothing for identical reads', () => {
    expect(hasAnyChange(diffBoard(board(), board()))).toBe(false);
  });

  it('identifies a changed stock row, need, and new activity by stable ids', () => {
    const c = diffBoard(board(), board({ available: 60, requested: 90, moves: ['m2', 'm1'], revision: 2 }));
    expect([...c.stock]).toEqual(['point-north:blanket']);
    expect([...c.needs]).toEqual(['shelter-a__blanket']);
    expect([...c.activity]).toEqual(['m2']);
    expect(c.revisionChanged).toBe(true);
    expect(c.revision).toBe(2);
  });

  it('detects a same-revision task change', () => {
    const c = diffBoard(board({ taskState: 'OPEN' }), board({ taskState: 'CLAIMED' }));
    expect(c.revisionChanged).toBe(false);
    expect([...c.tasks]).toEqual(['task-1']);
    expect(hasRowChanges(c)).toBe(true);
  });

  it('treats a brand-new task as changed', () => {
    expect([...diffBoard(board(), board({ taskState: 'OPEN' })).tasks]).toEqual(['task-1']);
  });
});

describe('diffShelter', () => {
  const shelter = (requested: number, revision: number, taskState = 'OPEN') =>
    ({ needs: [need(requested)], tasks: [task(taskState)], revision }) as never;

  it('compares only the shelter response contents', () => {
    const d = diffShelter(shelter(100, 1), shelter(90, 2, 'PICKED_UP'));
    expect([...d.needs]).toEqual(['shelter-a__blanket']);
    expect([...d.tasks]).toEqual(['task-1']);
    expect(d.revisionChanged).toBe(true);
    expect(diffShelter(shelter(100, 1), shelter(100, 1)).needs.size).toBe(0);
  });
});
