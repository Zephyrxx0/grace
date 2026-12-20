import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TaskView } from '@grace/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionContext } from './action-context';
import { CancelTaskDialog } from './cancel-task-dialog';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, cancelTask: vi.fn() };
});
import { ApiError, cancelTask } from '@/lib/api';

const mock = vi.mocked(cancelTask);
const task: TaskView = {
  taskId: 'task-abc', planId: 'plan-1', index: 3, pointId: 'p1', pointName: 'North Depot', shelterId: 's1',
  shelterName: 'Oak Shelter', sku: 'blanket', quantity: 40, state: 'OPEN', receivedQty: 0, unresolvedQty: 0,
  version: 7, updatedAt: '2025-01-01T10:00:00.000Z',
};

function setup() {
  const calls: string[] = [];
  const ctx: ActionContext = {
    token: 'tok', busy: null,
    onBusy: vi.fn((op) => void calls.push(`busy:${op}`)),
    refresh: vi.fn(async () => void calls.push('refresh')),
    notify: vi.fn(() => void calls.push('notify')),
    names: { point: () => 'North Depot', shelter: () => 'Oak Shelter' },
  };
  const onClose = vi.fn();
  render(<CancelTaskDialog task={task} ctx={ctx} onClose={onClose} />);
  return { ctx, onClose, calls, user: userEvent.setup() };
}
const confirm = () => screen.getByRole('button', { name: /^Cancel bundle$|Cancelling/ });

describe('CancelTaskDialog', () => {
  beforeEach(() => mock.mockReset());

  it('shows title, effects sentence and default reason', async () => {
    setup();
    expect(await screen.findByRole('dialog', { name: 'Cancel bundle #3' })).toBeInTheDocument();
    expect(screen.getByText("Returns 40 Blankets to available stock at North Depot and reduces Oak Shelter's committed need by 40.")).toBeInTheDocument();
    expect(screen.getByLabelText('Reason')).toHaveValue('Need reduced — not yet picked up');
  });

  it('requires a reason', async () => {
    const { user } = setup();
    await user.clear(await screen.findByLabelText('Reason'));
    expect(screen.getByText('Reason is required')).toBeInTheDocument();
    expect(confirm()).toBeDisabled();
  });

  it('sends the trimmed reason and expectedVersion, then refreshes before notifying', async () => {
    mock.mockResolvedValue({ data: {} } as never);
    const { user, ctx, onClose, calls } = setup();
    const box = await screen.findByLabelText('Reason');
    await user.clear(box);
    await user.type(box, '  Shelter no longer needs it  ');
    await user.click(confirm());
    await waitFor(() => expect(ctx.notify).toHaveBeenCalledWith({ kind: 'ok', message: 'Bundle cancelled — 40 blankets returned to available at North Depot.' }));
    expect(mock).toHaveBeenCalledWith('tok', 'task-abc', { expectedVersion: 7, reason: 'Shelter no longer needs it' });
    expect(onClose).toHaveBeenCalled();
    expect(calls).toEqual(['busy:cancel', 'refresh', 'notify', 'busy:null']);
  });

  it('closes with a conflict notice on INVALID_TRANSITION', async () => {
    mock.mockRejectedValueOnce(new ApiError('INVALID_TRANSITION', 409, 'Task was picked up.'));
    const { user, ctx, onClose, calls } = setup();
    await user.click(await screen.findByRole('button', { name: 'Cancel bundle' }));
    await waitFor(() => expect(ctx.notify).toHaveBeenCalledWith({ kind: 'conflict', message: 'Task was picked up.' }));
    expect(onClose).toHaveBeenCalled();
    expect(calls.indexOf('refresh')).toBeLessThan(calls.indexOf('notify'));
    expect(ctx.onBusy).toHaveBeenLastCalledWith(null);
  });

  it('shows other errors inline and stays open', async () => {
    mock.mockRejectedValueOnce(new ApiError('NETWORK', 0, 'Cannot reach the server.'));
    const { user, ctx, onClose } = setup();
    await user.click(await screen.findByRole('button', { name: 'Cancel bundle' }));
    expect(await screen.findByText('Cannot reach the server.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(ctx.notify).not.toHaveBeenCalled();
    expect(ctx.onBusy).toHaveBeenLastCalledWith(null);
  });
});
