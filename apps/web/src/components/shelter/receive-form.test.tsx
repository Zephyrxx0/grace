import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NeedView, TaskView } from '@grace/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReceiveForm } from './receive-form';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, receiveTask: vi.fn() };
});
import { ApiError, receiveTask } from '@/lib/api';

const mock = vi.mocked(receiveTask);
const task: TaskView = {
  taskId: 'k1', planId: 'p', index: 1, pointId: 'pt', pointName: 'Depot', shelterId: 's', shelterName: 'Oak',
  sku: 'blanket', quantity: 40, state: 'PICKED_UP', receivedQty: 0, unresolvedQty: 0, remainingExpected: null,
  version: 4, updatedAt: '2025-01-01T00:00:00Z',
};
const reply = (over: Partial<TaskView>) => ({ data: { task: { ...task, ...over }, revision: 2 } }) as never;

const needV: NeedView = {
  needId: 's__blanket', shelterId: 's', sku: 'blanket', requested: 100, delivered: 0, committed: 40, actionable: 60,
  urgent: false, overCommitted: false, version: 1, updatedAt: '2025-01-01T00:00:00Z',
};

function setup(t: TaskView = task, need?: NeedView) {
  const actions = { token: 't', refresh: vi.fn(async () => {}), notify: vi.fn() };
  render(<ReceiveForm task={t} actions={actions} need={need} />);
  return { actions, user: userEvent.setup() };
}
const confirm = () => screen.getByRole('button', { name: 'Confirm receipt' });

describe('ReceiveForm', () => {
  beforeEach(() => mock.mockReset());

  it('defaults to outstanding and disables Confirm until Yes/No', async () => {
    const { user } = setup({ ...task, receivedQty: 15, state: 'PARTIALLY_RECEIVED', remainingExpected: true });
    expect(screen.getByLabelText('Received quantity of 40')).toHaveValue(25);
    expect(confirm()).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'No' }));
    expect(confirm()).toBeEnabled();
    expect(screen.getByText(/becomes unresolved custody/)).toBeInTheDocument();
  });

  it('sends flag false, reports unresolved custody', async () => {
    mock.mockResolvedValue(reply({ receivedQty: 35, unresolvedQty: 5, remainingExpected: false, version: 5 }));
    const { user, actions } = setup();
    const input = screen.getByLabelText('Received quantity of 40');
    await user.clear(input);
    await user.type(input, '35');
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(confirm());
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'ok',
      message: '35 delivered, 5 unresolved custody. The coordinator must resolve them; your unmet need reopens for 5.' }));
    expect(mock).toHaveBeenCalledWith('t', 'k1', { receivedQuantity: 35, remainingExpected: false, expectedVersion: 4,
      requestId: expect.any(String) });
  });

  it('sends flag true and reports still expected', async () => {
    mock.mockResolvedValue(reply({ receivedQty: 30, unresolvedQty: 10, remainingExpected: true }));
    const { user, actions } = setup();
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.click(confirm());
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'ok',
      message: '30 received; 10 still expected and still committed.' }));
    expect(mock.mock.calls[0]![2]).toMatchObject({ remainingExpected: true });
  });

  it('confirms a full receipt', async () => {
    mock.mockResolvedValue(reply({ receivedQty: 40, state: 'DELIVERED' }));
    const { user, actions } = setup();
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(confirm());
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'ok', message: 'Receipt confirmed — 40 delivered.' }));
  });

  it('keeps the same requestId across a NETWORK retry', async () => {
    mock.mockRejectedValueOnce(new ApiError('NETWORK', 0, 'Cannot reach the server.'));
    mock.mockResolvedValueOnce(reply({ receivedQty: 40 }));
    const { user } = setup();
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(confirm());
    expect(await screen.findByText('Cannot reach the server.')).toBeInTheDocument();
    await user.click(confirm());
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(2));
    expect(mock.mock.calls[0]![2].requestId).toBe(mock.mock.calls[1]![2].requestId);
  });

  it('DUPLICATE_REQUEST refreshes then notifies', async () => {
    mock.mockRejectedValueOnce(new ApiError('DUPLICATE_REQUEST', 409, 'dup'));
    const { user, actions } = setup();
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(confirm());
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'conflict', message: 'That receipt was already recorded. Refreshed.' }));
    expect(actions.refresh).toHaveBeenCalled();
  });

  it('VERSION_CONFLICT uses the server message', async () => {
    mock.mockRejectedValueOnce(new ApiError('VERSION_CONFLICT', 409, 'Task changed.'));
    const { user, actions } = setup();
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(confirm());
    await waitFor(() => expect(actions.notify).toHaveBeenCalledWith({ kind: 'conflict', message: 'Task changed.' }));
  });

  it('blocks out-of-range quantity', async () => {
    const { user } = setup();
    const input = screen.getByLabelText('Received quantity of 40');
    await user.clear(input);
    await user.type(input, '41');
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(confirm());
    expect(screen.getByText('Enter a whole number from 0 to 40.')).toBeInTheDocument();
    expect(mock).not.toHaveBeenCalled();
  });

  describe('estimate', () => {
    const enter = async (user: ReturnType<typeof userEvent.setup>, v: string) => {
      const input = screen.getByLabelText('Received quantity of 40');
      await user.clear(input);
      if (v) await user.type(input, v);
    };
    const EST = 'Estimate — the server confirms the result';

    it('shows a prompt until a choice is made', async () => {
      const { user } = setup(task, needV);
      expect(screen.getByText(/Enter a valid quantity and choose Yes or No/)).toBeInTheDocument();
      expect(screen.queryByText(EST)).toBeNull();
      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      expect(screen.getByText(EST)).toBeInTheDocument();
      await enter(user, '41');
      expect(screen.queryByText(EST)).toBeNull();
      await enter(user, '');
      expect(screen.queryByText(EST)).toBeNull();
    });

    it('35/40 Yes', async () => {
      const { user } = setup(task, needV);
      await enter(user, '35');
      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      expect(screen.getByText('delivered +35')).toBeInTheDocument();
      expect(screen.getByText('5 still expected and stays committed')).toBeInTheDocument();
      expect(screen.getByText('commitment released 35')).toBeInTheDocument();
      expect(screen.getByText('unmet need after: 60')).toBeInTheDocument();
    });

    it('35/40 No', async () => {
      const { user } = setup(task, needV);
      await enter(user, '35');
      await user.click(screen.getByRole('radio', { name: 'No' }));
      expect(screen.getByText('5 become unresolved custody — your unmet need reopens for 5')).toBeInTheDocument();
      expect(screen.getByText('commitment released 40')).toBeInTheDocument();
      expect(screen.getByText('unmet need after: 65')).toBeInTheDocument();
    });

    it.each(['Yes', 'No'])('40/40 %s omits the remainder line', async (c) => {
      const { user } = setup(task, needV);
      await user.click(screen.getByRole('radio', { name: c }));
      expect(screen.getByText('delivered +40')).toBeInTheDocument();
      expect(screen.queryByText(/still expected and stays|become unresolved custody/)).toBeNull();
      expect(screen.getByText('unmet need after: 60')).toBeInTheDocument();
    });

    it('0 received No reopens everything', async () => {
      const { user } = setup(task, needV);
      await enter(user, '0');
      await user.click(screen.getByRole('radio', { name: 'No' }));
      expect(screen.getByText('delivered +0')).toBeInTheDocument();
      expect(screen.getByText('40 become unresolved custody — your unmet need reopens for 40')).toBeInTheDocument();
      expect(screen.getByText('unmet need after: 100')).toBeInTheDocument();
    });

    it('0 received Yes keeps all committed', async () => {
      const { user } = setup(task, needV);
      await enter(user, '0');
      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      expect(screen.getByText('40 still expected and stays committed')).toBeInTheDocument();
      expect(screen.getByText('unmet need after: 60')).toBeInTheDocument();
    });

    it('prior partial task uses outstanding', async () => {
      const t = { ...task, receivedQty: 20, state: 'PARTIALLY_RECEIVED', remainingExpected: true } as TaskView;
      const { user } = setup(t, { ...needV, delivered: 20, committed: 20 });
      await enter(user, '15');
      await user.click(screen.getByRole('radio', { name: 'No' }));
      expect(screen.getByText('5 become unresolved custody — your unmet need reopens for 5')).toBeInTheDocument();
      expect(screen.getByText('commitment released 20')).toBeInTheDocument();
      expect(screen.getByText('unmet need after: 65')).toBeInTheDocument();
    });

    it('shows no projection without need', async () => {
      const { user } = setup();
      await user.click(screen.getByRole('radio', { name: 'Yes' }));
      expect(screen.queryByText(EST)).toBeNull();
      expect(screen.queryByText(/Enter a valid quantity and choose/)).toBeNull();
    });
  });
});
