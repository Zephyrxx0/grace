import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NeedView } from '@grace/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NeedCard } from './need-card';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, patchNeed: vi.fn() };
});
import { ApiError, patchNeed } from '@/lib/api';

const mock = vi.mocked(patchNeed);
const need: NeedView = {
  needId: 'n1', shelterId: 'shelter-a', sku: 'blanket', requested: 100, delivered: 10, committed: 20,
  actionable: 70, urgent: false, overCommitted: false, version: 7, updatedAt: '2025-01-01T00:00:00Z',
};
const response = (over: object = {}) => ({
  data: { need, actionable: 60, overCommitted: false, revision: 3,
    impact: { previousActionable: 70, newActionable: 60, lockedCommitted: 0, note: 'Note.' }, ...over },
});

function setup(n: NeedView = need) {
  const order: string[] = [];
  const actions = {
    token: 't',
    refresh: vi.fn(async () => { order.push('refresh'); }),
    notify: vi.fn(() => { order.push('notify'); }),
  };
  render(<NeedCard need={n} actions={actions} />);
  return { actions, order, user: userEvent.setup() };
}
async function save(user: ReturnType<typeof userEvent.setup>, value = '90') {
  const input = screen.getByLabelText('Requested');
  await user.clear(input);
  await user.type(input, value);
  await user.click(screen.getByRole('button', { name: 'Save' }));
}

describe('NeedCard', () => {
  beforeEach(() => mock.mockReset());

  it('shows heading, status line and over-committed badge', () => {
    setup({ ...need, overCommitted: true });
    expect(screen.getByText('Blankets')).toBeInTheDocument();
    expect(screen.getByText(/delivered 10 · committed 20 · actionable 70/)).toBeInTheDocument();
    expect(screen.getByText('Over-committed')).toBeInTheDocument();
  });

  it('sends expectedVersion and notifies impact after refresh', async () => {
    mock.mockResolvedValue(response() as never);
    const { user, actions, order } = setup();
    await save(user);
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'ok', message: 'Actionable 70 → 60. Note.' }));
    expect(mock).toHaveBeenCalledWith('t', 'n1', { requested: 90, urgent: false, expectedVersion: 7 });
    expect(order).toEqual(['refresh', 'notify']);
  });

  it('notifies a conflict when overCommitted', async () => {
    mock.mockResolvedValue(response({ overCommitted: true }) as never);
    const { user, actions } = setup();
    await save(user);
    await waitFor(() => expect(actions.notify).toHaveBeenCalledTimes(1));
    expect(actions.notify).toHaveBeenCalledWith({
      kind: 'conflict',
      message: 'Actionable 70 → 60. Note. You asked for less than what is already promised. The coordinator must review cancellations; nothing was removed automatically.',
    });
  });

  it.each(['VERSION_CONFLICT', 'NOT_FOUND'])('%s refreshes then notifies conflict', async (code) => {
    mock.mockRejectedValueOnce(new ApiError(code as never, 409, 'x'));
    const { user, actions, order } = setup();
    await save(user);
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({
      kind: 'conflict', message: 'Your need changed elsewhere. Refreshed — review before saving again.' }));
    expect(order).toEqual(['refresh', 'notify']);
  });

  it('blocks out-of-range values client-side', async () => {
    const { user } = setup();
    await save(user, '10001');
    expect(screen.getByText('Enter a whole number from 0 to 10000.')).toBeInTheDocument();
    expect(mock).not.toHaveBeenCalled();
  });

  it('shows other errors inline', async () => {
    mock.mockRejectedValueOnce(new ApiError('NETWORK', 0, 'Cannot reach the server.'));
    const { user, actions } = setup();
    await save(user);
    expect(await screen.findByText('Cannot reach the server.')).toBeInTheDocument();
    expect(actions.notify).not.toHaveBeenCalled();
  });
});
