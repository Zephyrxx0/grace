import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TaskView } from '@grace/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { ActionContext } from './action-context';
import { TaskTable } from './task-table';

const base: TaskView = {
  taskId: 'task-abc', planId: 'plan-1', index: 1, pointId: 'p1', pointName: 'North Depot', shelterId: 's1',
  shelterName: 'Oak Shelter', sku: 'blanket', quantity: 40, state: 'OPEN', receivedQty: 0, unresolvedQty: 0,
  version: 1, updatedAt: '2025-01-01T10:00:00.000Z',
};
const mk = (over: Partial<TaskView>): TaskView => ({ ...base, ...over });
const makeCtx = (busy: string | null = null): ActionContext => ({
  token: 't', busy, onBusy: vi.fn(), refresh: vi.fn(), notify: vi.fn(),
  names: { point: (id) => `Point ${id}`, shelter: (id) => `Shelter ${id}` },
});
const partial = (over: Partial<TaskView>) => mk({ state: 'PARTIALLY_RECEIVED', receivedQty: 30, unresolvedQty: 10, remainingExpected: false, ...over });

const cases: [string, TaskView, boolean, boolean][] = [
  ['OPEN', mk({ state: 'OPEN' }), true, false],
  ['CLAIMED', mk({ state: 'CLAIMED', claimedByName: 'Sam' }), true, false],
  ['PICKED_UP', mk({ state: 'PICKED_UP', remainingExpected: null }), false, false],
  ['PARTIALLY_RECEIVED remainingExpected false', partial({}), false, true],
  ['PARTIALLY_RECEIVED remainingExpected true', partial({ remainingExpected: true }), false, false],
  ['PARTIALLY_RECEIVED unresolved 0', partial({ unresolvedQty: 0 }), false, false],
  ['DELIVERED', mk({ state: 'DELIVERED', receivedQty: 40 }), false, false],
  ['CANCELLED', mk({ state: 'CANCELLED' }), false, false],
];

describe('TaskTable', () => {
  it.each(cases)('%s shows cancel=%s resolve=%s correctly', (_n, task, cancel, resolve) => {
    render(<TaskTable tasks={[task]} ctx={makeCtx()} />);
    expect(screen.queryByRole('button', { name: 'Cancel bundle #1' }) !== null).toBe(cancel);
    expect(screen.queryByRole('button', { name: 'Resolve bundle #1' }) !== null).toBe(resolve);
  });

  it('renders route, state, claimant and custody columns', () => {
    render(<TaskTable tasks={[partial({ claimedByName: 'Sam' })]} ctx={makeCtx()} />);
    expect(screen.getByText('#1')).toHaveAttribute('title', 'task-abc');
    expect(screen.getByText('Point p1 → Shelter s1')).toBeInTheDocument();
    expect(screen.getByText('Partially received')).toBeInTheDocument();
    expect(screen.getByText('Sam')).toBeInTheDocument();
    expect(screen.getByText('received 30 / unresolved 10')).toBeInTheDocument();
  });

  it('shows dashes for unclaimed tasks without custody', () => {
    render(<TaskTable tasks={[mk({})]} ctx={makeCtx()} />);
    expect(screen.getAllByText('—')).toHaveLength(2);
  });

  it('disables action buttons while another operation is busy', () => {
    render(<TaskTable tasks={[mk({}), partial({ taskId: 'x', index: 2 })]} ctx={makeCtx('approve')} />);
    expect(screen.getByRole('button', { name: 'Cancel bundle #1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Resolve bundle #2' })).toBeDisabled();
  });

  it('shows the empty state', () => {
    render(<TaskTable tasks={[]} ctx={makeCtx()} />);
    expect(screen.getByText('No bundles yet')).toBeInTheDocument();
    expect(screen.getByText('Approve a proposal to create pickup tasks.')).toBeInTheDocument();
  });

  it('opens the cancel and resolve dialogs one at a time', async () => {
    const user = userEvent.setup();
    render(<TaskTable tasks={[mk({}), partial({ taskId: 'x', index: 2 })]} ctx={makeCtx()} />);
    await user.click(screen.getByRole('button', { name: 'Cancel bundle #1' }));
    expect(await screen.findByRole('dialog', { name: 'Cancel bundle #1' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep bundle' }));
    await user.click(screen.getByRole('button', { name: 'Resolve bundle #2' }));
    expect(await screen.findByRole('dialog', { name: 'Resolve bundle #2' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Cancel bundle #1' })).not.toBeInTheDocument();
  });

  it('marks changed rows by taskId only', () => {
    const tasks = [mk({}), mk({ taskId: 'task-def', index: 2 })];
    render(<TaskTable tasks={tasks} ctx={makeCtx()} changedIds={new Set(['task-def'])} />);
    const changed = screen.getByText('#2').closest('tr')!;
    const other = screen.getByText('#1').closest('tr')!;
    expect(changed).toHaveAttribute('data-changed', 'true');
    expect(changed).toHaveClass('row-changed');
    expect(other).not.toHaveAttribute('data-changed');
    expect(other).not.toHaveClass('row-changed');
  });
});
