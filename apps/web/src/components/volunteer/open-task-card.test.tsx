import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeActions, makeTask } from './fixtures';
import { OpenTaskCard } from './open-task-card';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, claimTask: vi.fn() };
});
import { ApiError, claimTask } from '@/lib/api';

const mock = vi.mocked(claimTask);
const claimBtn = () => screen.getByRole('button', { name: 'Claim 40 Blankets bundle to Oak Shelter' });

function setup(task = makeTask(), claimLocked = false) {
  const { actions, calls } = makeActions();
  const onClaiming = vi.fn((id: string | null) => void calls.push(`claiming:${id}`));
  render(<ul><OpenTaskCard task={task} actions={actions} claimLocked={claimLocked} onClaiming={onClaiming} /></ul>);
  return { actions, calls, onClaiming, user: userEvent.setup() };
}

describe('OpenTaskCard', () => {
  beforeEach(() => mock.mockReset());

  it('shows route, quantity and distance', () => {
    setup();
    expect(screen.getByText('North Depot → Oak Shelter')).toBeInTheDocument();
    expect(screen.getByText('40 Blankets')).toBeInTheDocument();
    expect(screen.getByText('3.2 km (est. one-way)')).toBeInTheDocument();
  });

  it('hides distance when unknown', () => {
    setup(makeTask({ distanceKm: null }));
    expect(screen.queryByText(/km/)).not.toBeInTheDocument();
  });

  it('claims with expectedVersion, refreshes, then notifies', async () => {
    mock.mockResolvedValue({ data: {} } as never);
    const { user, actions, calls } = setup();
    await user.click(claimBtn());
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'ok', message: 'Bundle claimed — pick it up and confirm pickup.' }));
    expect(mock).toHaveBeenCalledWith('tok', 'task-1', { expectedVersion: 7 });
    expect(calls).toEqual(['claiming:task-1', 'refresh', 'notify', 'claiming:null']);
  });

  it('reports TASK_ALREADY_CLAIMED after refreshing', async () => {
    mock.mockRejectedValueOnce(new ApiError('TASK_ALREADY_CLAIMED', 409, 'raw'));
    const { user, actions, calls } = setup();
    await user.click(claimBtn());
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'conflict', message: 'Another volunteer just claimed this bundle. The list has been refreshed.' }));
    expect(calls.indexOf('refresh')).toBeLessThan(calls.indexOf('notify'));
  });

  it('refreshes on VERSION_CONFLICT and shows the server message', async () => {
    mock.mockRejectedValueOnce(new ApiError('VERSION_CONFLICT', 409, 'Bundle changed'));
    const { user, actions, calls } = setup();
    await user.click(claimBtn());
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'conflict', message: 'Bundle changed' }));
    expect(calls.indexOf('refresh')).toBeLessThan(calls.indexOf('notify'));
  });

  it('notifies other errors without refreshing or retrying', async () => {
    mock.mockRejectedValueOnce(new ApiError('INTERNAL', 500, 'Server down'));
    const { user, actions } = setup();
    await user.click(claimBtn());
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'conflict', message: 'Server down' }));
    expect(actions.refresh).not.toHaveBeenCalled();
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('shows Claiming… and is disabled while pending', async () => {
    let release!: () => void;
    mock.mockReturnValue(new Promise((r) => { release = () => r({ data: {} }); }) as never);
    const { user } = setup();
    await user.click(claimBtn());
    expect(await screen.findByRole('button', { name: /Claim 40/ })).toHaveTextContent('Claiming…');
    expect(claimBtn()).toBeDisabled();
    release();
  });

  it('is disabled when another claim is in flight', () => {
    setup(makeTask(), true);
    expect(claimBtn()).toBeDisabled();
  });
});
