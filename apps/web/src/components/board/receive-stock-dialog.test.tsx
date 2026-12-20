import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReceiveStockDialog } from './receive-stock-dialog';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, receiveStock: vi.fn() };
});
import { ApiError, receiveStock } from '@/lib/api';

const mock = vi.mocked(receiveStock);
const points = [{ pointId: 'p1', name: 'North Depot' }, { pointId: 'p2', name: 'South Depot' }];

function setup() {
  const props = { open: true, onOpenChange: vi.fn(), points, token: 't', onDone: vi.fn(), onConflict: vi.fn() };
  render(<ReceiveStockDialog {...props} />);
  return { ...props, user: userEvent.setup() };
}
const fill = async (user: ReturnType<typeof userEvent.setup>, qty: string) => {
  const input = await screen.findByLabelText('Quantity');
  await user.clear(input);
  if (qty) await user.type(input, qty);
};
const submit = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: /Receive$|Saving/ }));

describe('ReceiveStockDialog', () => {
  beforeEach(() => mock.mockReset());

  it('submits with a uuid requestId and reports success', async () => {
    mock.mockResolvedValue({ data: {} } as never);
    const { user, onDone, onOpenChange } = setup();
    await fill(user, '20');
    await submit(user);
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('+20 blankets received at North Depot'));
    expect(mock).toHaveBeenCalledTimes(1);
    const body = mock.mock.calls[0]![1];
    expect(body).toMatchObject({ pointId: 'p1', sku: 'blanket', quantity: 20, reason: undefined });
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('keeps the dialog open on NETWORK error and reuses requestId', async () => {
    mock.mockRejectedValueOnce(new ApiError('NETWORK', 0, 'Cannot reach the server.'));
    mock.mockResolvedValueOnce({ data: {} } as never);
    const { user, onDone, onOpenChange } = setup();
    await fill(user, '5');
    await submit(user);
    expect(await screen.findByText('Cannot reach the server.')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    await submit(user);
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(mock).toHaveBeenCalledTimes(2);
    expect(mock.mock.calls[1]![1].requestId).toBe(mock.mock.calls[0]![1].requestId);
  });

  it.each([
    ['DUPLICATE_REQUEST', 'That request was already processed. Board refreshed.'],
    ['VERSION_CONFLICT', 'Stock changed while saving. Board refreshed — check the new quantity before retrying.'],
  ])('%s calls onConflict and closes', async (code, message) => {
    mock.mockRejectedValueOnce(new ApiError(code, 409, 'x'));
    const { user, onConflict, onOpenChange, onDone } = setup();
    await fill(user, '5');
    await submit(user);
    await waitFor(() => expect(onConflict).toHaveBeenCalledWith(message));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onDone).not.toHaveBeenCalled();
  });

  it.each(['0', '1.5', ''])('rejects invalid quantity "%s" without calling the API', async (qty) => {
    const { user } = setup();
    await fill(user, qty);
    await submit(user);
    expect(await screen.findByText('Enter a whole number from 1 to 10000.')).toBeInTheDocument();
    expect(mock).not.toHaveBeenCalled();
  });

  it('shows Saving… and disables the button while pending', async () => {
    let resolve!: (v: never) => void;
    mock.mockReturnValue(new Promise((r) => { resolve = r as never; }));
    const { user } = setup();
    await fill(user, '5');
    await submit(user);
    const btn = await screen.findByRole('button', { name: 'Saving…' });
    expect(btn).toBeDisabled();
    expect(screen.getByLabelText('Quantity')).toBeDisabled();
    resolve({ data: {} } as never);
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(1));
  });
});
