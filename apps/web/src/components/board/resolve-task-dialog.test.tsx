import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TaskView } from '@grace/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionContext } from './action-context';
import { ResolveTaskDialog } from './resolve-task-dialog';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, resolveTask: vi.fn() };
});
import { ApiError, resolveTask } from '@/lib/api';

const mock = vi.mocked(resolveTask);
const task: TaskView = {
  taskId: 'task-abc', planId: 'plan-1', index: 2, pointId: 'p1', pointName: 'North Depot', shelterId: 's1',
  shelterName: 'Oak Shelter', sku: 'jacket', quantity: 40, state: 'PARTIALLY_RECEIVED', receivedQty: 30,
  unresolvedQty: 10, remainingExpected: false, version: 5, updatedAt: '2025-01-01T10:00:00.000Z',
};

function setup() {
  const ctx: ActionContext = {
    token: 'tok', busy: null, onBusy: vi.fn(), refresh: vi.fn().mockResolvedValue(undefined), notify: vi.fn(),
    names: { point: () => 'North Depot', shelter: () => 'Oak Shelter' },
  };
  const onClose = vi.fn();
  render(<ResolveTaskDialog task={task} ctx={ctx} onClose={onClose} />);
  return { ctx, onClose, user: userEvent.setup() };
}
const confirm = () => screen.getByRole('button', { name: /^Resolve 10 units$|Resolving/ });

describe('ResolveTaskDialog', () => {
  beforeEach(() => mock.mockReset());

  it('shows custody summary and keeps confirm disabled until a choice is made', async () => {
    const { user } = setup();
    expect(await screen.findByText('10 units of Jackets in unresolved custody for Oak Shelter')).toBeInTheDocument();
    expect(screen.getByText('What happened to these units?')).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(confirm()).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Lost: in transit → lost.' }));
    expect(confirm()).toBeEnabled();
  });

  it('sends the chosen outcome, refreshes, then notifies', async () => {
    mock.mockResolvedValue({ data: {} } as never);
    const { user, ctx, onClose } = setup();
    await user.click(await screen.findByRole('radio', { name: /^Returned to stock/ }));
    await user.click(confirm());
    await waitFor(() => expect(ctx.notify).toHaveBeenCalledWith({ kind: 'ok', message: 'Resolved 10 units as returned.' }));
    expect(mock).toHaveBeenCalledWith('tok', 'task-abc', { outcome: 'RETURNED', expectedVersion: 5 });
    expect(onClose).toHaveBeenCalled();
    expect(ctx.onBusy).toHaveBeenNthCalledWith(1, 'resolve');
    expect(ctx.onBusy).toHaveBeenLastCalledWith(null);
    expect(vi.mocked(ctx.refresh).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(ctx.notify).mock.invocationCallOrder[0]!);
  });

  it('closes with a conflict notice on VERSION_CONFLICT', async () => {
    mock.mockRejectedValueOnce(new ApiError('VERSION_CONFLICT', 409, 'Task changed.'));
    const { user, ctx, onClose } = setup();
    await user.click(await screen.findByRole('radio', { name: /^Actually delivered/ }));
    await user.click(confirm());
    await waitFor(() => expect(ctx.notify).toHaveBeenCalledWith({ kind: 'conflict', message: 'Task changed.' }));
    expect(mock).toHaveBeenCalledWith('tok', 'task-abc', { outcome: 'DELIVERED', expectedVersion: 5 });
    expect(onClose).toHaveBeenCalled();
    expect(ctx.refresh).toHaveBeenCalled();
  });

  it('shows other errors inline and stays open', async () => {
    mock.mockRejectedValueOnce(new ApiError('NETWORK', 0, 'Cannot reach the server.'));
    const { user, onClose } = setup();
    await user.click(await screen.findByRole('radio', { name: /^Lost/ }));
    await user.click(confirm());
    expect(await screen.findByText('Cannot reach the server.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});
