import { render, screen, within } from '@testing-library/react';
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

  describe('details', () => {
    const open = async (n = 1) => {
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: `Show details for bundle #${n}` }));
      return user;
    };
    const region = (id: string) => document.getElementById(`task-details-${id}`)!;
    const labels = (id: string) => within(region(id)).getAllByRole('term').map((e) => e.textContent);

    it('toggles with aria-expanded and aria-controls', async () => {
      render(<TaskTable tasks={[mk({})]} ctx={makeCtx()} />);
      const btn = screen.getByRole('button', { name: 'Show details for bundle #1' });
      expect(btn).toHaveAttribute('aria-expanded', 'false');
      expect(btn).toHaveAttribute('aria-controls', 'task-details-task-abc');
      const user = userEvent.setup();
      await user.click(btn);
      expect(screen.getByRole('button', { name: 'Hide details for bundle #1' })).toHaveAttribute('aria-expanded', 'true');
      expect(region('task-abc')).toBeInTheDocument();
      expect(screen.getByText('Current lifecycle milestones from the task record — not a full event log.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Hide details for bundle #1' }));
      expect(region('task-abc')).toBeNull();
    });

    it('opens and closes with Enter and Space', async () => {
      const user = userEvent.setup();
      render(<TaskTable tasks={[mk({})]} ctx={makeCtx()} />);
      screen.getByRole('button', { name: 'Show details for bundle #1' }).focus();
      await user.keyboard('{Enter}');
      expect(region('task-abc')).toBeInTheDocument();
      await user.keyboard(' ');
      expect(region('task-abc')).toBeNull();
    });

    it('OPEN shows only ids, version and updated', async () => {
      render(<TaskTable tasks={[mk({})]} ctx={makeCtx()} />);
      await open();
      expect(labels('task-abc')).toEqual(['Task ID', 'Plan ID', 'Version', 'Last updated']);
      expect(within(region('task-abc')).queryByText(/created|opened/i)).toBeNull();
    });

    it('CLAIMED shows claimant, falling back to claimedBy', async () => {
      render(<TaskTable tasks={[mk({ state: 'CLAIMED', claimedBy: 'u9', claimedAt: '2025-01-01T10:05:00.000Z' })]} ctx={makeCtx()} />);
      await open();
      expect(within(region('task-abc')).getByText(/^u9 at /)).toBeInTheDocument();
    });

    it('PICKED_UP shows pickup time and no remaining-expected', async () => {
      render(<TaskTable tasks={[mk({ state: 'PICKED_UP', claimedByName: 'Sam', pickedUpAt: '2025-01-01T10:10:00.000Z', remainingExpected: null })]} ctx={makeCtx()} />);
      await open();
      expect(labels('task-abc')).toEqual(['Task ID', 'Plan ID', 'Claimed by', 'Picked up', 'Version', 'Last updated']);
    });

    it.each([[false, 'no'], [true, 'yes']])('PARTIALLY_RECEIVED remainingExpected=%s', async (flag, text) => {
      render(<TaskTable tasks={[partial({ remainingExpected: flag, receivedAt: '2025-01-01T10:15:00.000Z' })]} ctx={makeCtx()} />);
      await open();
      const r = within(region('task-abc'));
      expect(r.getByText('Received').nextSibling).toHaveTextContent(/^30 of 40 at /);
      expect(r.getByText('Unresolved custody').nextSibling).toHaveTextContent('10');
      expect(r.getByText('Remaining expected').nextSibling).toHaveTextContent(text);
    });

    it('omits remaining expected when not partially received or not boolean', async () => {
      render(<TaskTable tasks={[partial({ remainingExpected: null })]} ctx={makeCtx()} />);
      await open();
      expect(labels('task-abc')).not.toContain('Remaining expected');
    });

    it('CANCELLED shows cancellation fields only when present', async () => {
      const t = mk({ state: 'CANCELLED', cancelledAt: '2025-01-01T10:20:00.000Z', cancelledBy: 'coord', cancelReason: 'Road closed' });
      render(<TaskTable tasks={[t]} ctx={makeCtx()} />);
      await open();
      expect(within(region('task-abc')).getByText('Cancelled').nextSibling).toHaveTextContent(/by coord · reason: Road closed/);
      expect(labels('task-abc')).not.toContain('Resolved');
    });

    it('resolved variant shows Resolved and omits zero unresolved', async () => {
      render(<TaskTable tasks={[partial({ unresolvedQty: 0, resolvedAt: '2025-01-01T10:30:00.000Z' })]} ctx={makeCtx()} />);
      await open();
      expect(labels('task-abc')).toContain('Resolved');
      expect(labels('task-abc')).not.toContain('Unresolved custody');
    });

    it('keeps expansion on the same taskId when rows are re-ordered', async () => {
      const a = mk({});
      const b = mk({ taskId: 'task-def', index: 2 });
      const { rerender } = render(<TaskTable tasks={[a, b]} ctx={makeCtx()} />);
      await open(2);
      rerender(<TaskTable tasks={[b, a]} ctx={makeCtx()} />);
      expect(region('task-def')).toBeInTheDocument();
      expect(region('task-abc')).toBeNull();
      expect(screen.getByRole('button', { name: 'Hide details for bundle #2' })).toHaveAttribute('aria-expanded', 'true');
    });

    it('gives each row a task anchor id', () => {
      render(<TaskTable tasks={[mk({})]} ctx={makeCtx()} />);
      expect(document.getElementById('task-task-abc')?.tagName).toBe('TR');
    });
  });
});

describe('TaskTable filters and sorting', () => {
  const six = [
    mk({ taskId: 't1', index: 1, sku: 'blanket', quantity: 40 }),
    mk({ taskId: 't2', index: 2, sku: 'jacket', quantity: 9, state: 'CLAIMED' }),
    mk({ taskId: 't3', index: 3, sku: 'blanket', quantity: 100, state: 'CLAIMED', shelterId: 's2' }),
    mk({ taskId: 't4', index: 4, sku: 'blanket', quantity: 40, state: 'CLAIMED' }),
    mk({ taskId: 't5', index: 5, sku: 'jacket', quantity: 5, state: 'DELIVERED', receivedQty: 5 }),
    mk({ taskId: 't6', index: 6, sku: 'jacket', quantity: 7, state: 'CANCELLED' }),
  ];
  const pick = async (user: ReturnType<typeof userEvent.setup>, label: string, option: string) => {
    await user.click(screen.getByRole('combobox', { name: label }));
    await user.click(await screen.findByRole('option', { name: option }));
  };
  const order = () => screen.getAllByText(/^#\d+$/).map((e) => e.textContent);
  const setup = () => {
    const user = userEvent.setup();
    render(<TaskTable tasks={six} ctx={makeCtx()} />);
    return user;
  };

  it('labels every control and shows the loaded count and data-safety note', () => {
    setup();
    for (const l of ['State', 'Shelter', 'SKU', 'Sort by']) expect(screen.getByRole('combobox', { name: l })).toBeInTheDocument();
    expect(screen.getByText('Showing 6 of 6 loaded')).toBeInTheDocument();
    expect(screen.getByText(/never change bundles or stock/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset filters' })).toBeDisabled();
  });

  it('combines state and SKU filters', async () => {
    const user = setup();
    await pick(user, 'State', 'Claimed');
    await pick(user, 'SKU', 'Blankets');
    expect(order()).toEqual(['#3', '#4']);
    expect(screen.getByText('Showing 2 of 6 loaded')).toBeInTheDocument();
  });

  it('sorts quantity numerically (100 before 40 before 9) with stable ties', async () => {
    const user = setup();
    await pick(user, 'Sort by', 'Quantity (high to low)');
    expect(order()).toEqual(['#3', '#1', '#4', '#2', '#6', '#5']);
  });

  it('reset restores defaults', async () => {
    const user = setup();
    await pick(user, 'State', 'Delivered');
    await pick(user, 'Sort by', 'Quantity (high to low)');
    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(order()).toEqual(['#1', '#2', '#3', '#4', '#5', '#6']);
    expect(screen.getByText('Showing 6 of 6 loaded')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'State' })).toHaveTextContent('All states');
  });

  it('shows a no-match state distinct from the empty state', async () => {
    const user = setup();
    await pick(user, 'State', 'Delivered');
    await pick(user, 'SKU', 'Blankets');
    expect(screen.getByText('No bundles match these filters.')).toBeInTheDocument();
    expect(screen.queryByText('No bundles yet')).toBeNull();
    expect(screen.getByText('Showing 0 of 6 loaded')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[1]);
    expect(order()).toHaveLength(6);
  });

  it('keeps the expanded row attached to its taskId after a sort change', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Show details for bundle #2' }));
    await pick(user, 'Sort by', 'Quantity (high to low)');
    const btn = screen.getByRole('button', { name: 'Hide details for bundle #2' });
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    const row = document.getElementById('task-t2')!;
    expect(row.nextElementSibling?.firstElementChild?.id).toBe(btn.getAttribute('aria-controls'));
  });

  it('keeps cancel only on eligible rows while filtered', async () => {
    const user = setup();
    await pick(user, 'State', 'Claimed');
    expect(screen.getAllByRole('button', { name: /^Cancel bundle/ })).toHaveLength(3);
    await pick(user, 'State', 'Delivered');
    expect(screen.queryByRole('button', { name: /^Cancel bundle/ })).toBeNull();
  });
});
