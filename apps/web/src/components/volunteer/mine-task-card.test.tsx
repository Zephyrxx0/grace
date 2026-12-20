import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeActions, makeTask } from './fixtures';
import { MineTaskCard } from './mine-task-card';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, pickupTask: vi.fn() };
});
import { ApiError, pickupTask } from '@/lib/api';

const mock = vi.mocked(pickupTask);
const pickupBtn = () => screen.getByRole('button', { name: 'Confirm pickup of 40 Blankets to Oak Shelter' });
const CLAIMED = { state: 'CLAIMED' as const, claimedAt: '2025-01-01T10:05:06.000Z' };

function setup(over = CLAIMED as Parameters<typeof makeTask>[0]) {
  const { actions, calls } = makeActions();
  render(<ul><MineTaskCard task={makeTask(over)} actions={actions} /></ul>);
  return { actions, calls, user: userEvent.setup() };
}

describe('MineTaskCard', () => {
  beforeEach(() => mock.mockReset());

  it('CLAIMED shows badge, claimed time and the pickup button', () => {
    setup();
    expect(screen.getByText('Claimed')).toBeInTheDocument();
    expect(screen.getByText(/^Claimed \d{2}:\d{2}:\d{2}$/)).toBeInTheDocument();
    expect(pickupBtn()).toBeInTheDocument();
  });

  it.each([
    [{ state: 'PICKED_UP' }, 'Waiting for the shelter to confirm receipt.'],
    [{ state: 'PARTIALLY_RECEIVED', receivedQty: 30, unresolvedQty: 5, remainingExpected: true }, '30 of 40 received · 5 unresolved custody · remaining expected'],
    [{ state: 'PARTIALLY_RECEIVED', receivedQty: 30 }, '30 of 40 received'],
    [{ state: 'DELIVERED', receivedQty: 40 }, 'Delivered — 40 of 40 received.'],
    [{ state: 'CANCELLED', cancelReason: 'Need reduced' }, 'Cancelled by coordinator — Need reduced'],
    [{ state: 'CANCELLED' }, 'Cancelled by coordinator'],
  ] as const)('%j shows its text and no pickup button', (over, text) => {
    setup(over as Parameters<typeof makeTask>[0]);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('picks up with expectedVersion, refreshes, then notifies', async () => {
    mock.mockResolvedValue({ data: {} } as never);
    const { user, actions, calls } = setup();
    await user.click(pickupBtn());
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'ok', message: 'Picked up — the shelter confirms receipt.' }));
    expect(mock).toHaveBeenCalledWith('tok', 'task-1', { expectedVersion: 7 });
    expect(calls).toEqual(['refresh', 'notify']);
  });

  it.each(['VERSION_CONFLICT', 'INVALID_TRANSITION', 'FORBIDDEN'] as const)('%s refreshes then notifies conflict', async (code) => {
    mock.mockRejectedValueOnce(new ApiError(code, 409, 'Nope'));
    const { user, actions, calls } = setup();
    await user.click(pickupBtn());
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'conflict', message: 'Nope' }));
    expect(calls).toEqual(['refresh', 'notify']);
  });

  it('shows other errors inline without refreshing', async () => {
    mock.mockRejectedValueOnce(new ApiError('INTERNAL', 500, 'Server down'));
    const { user, actions } = setup();
    await user.click(pickupBtn());
    expect(await screen.findByText('Server down')).toBeInTheDocument();
    expect(actions.refresh).not.toHaveBeenCalled();
    expect(actions.notify).not.toHaveBeenCalled();
  });

  it('shows Saving… while pending', async () => {
    let release!: () => void;
    mock.mockReturnValue(new Promise((r) => { release = () => r({ data: {} }); }) as never);
    const { user } = setup();
    await user.click(pickupBtn());
    expect(await screen.findByRole('button')).toHaveTextContent('Saving…');
    release();
  });
});
