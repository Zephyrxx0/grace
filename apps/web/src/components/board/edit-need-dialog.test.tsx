import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NeedView } from '@grace/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EditNeedDialog } from './edit-need-dialog';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, patchNeed: vi.fn() };
});
import { ApiError, patchNeed } from '@/lib/api';

const mock = vi.mocked(patchNeed);
const need: NeedView = {
  needId: 'n1', shelterId: 'shelter-a', sku: 'blanket', requested: 100, delivered: 0, committed: 0,
  actionable: 100, urgent: false, overCommitted: false, version: 7, updatedAt: '2025-01-01T00:00:00Z',
};
const response = (over: object = {}) => ({
  data: { need, actionable: 90, overCommitted: false, revision: 3,
    impact: { previousActionable: 100, newActionable: 90, lockedCommitted: 0, note: 'Note.' }, ...over },
});

function setup() {
  const props = { need, shelterName: 'Oak Shelter', token: 't', onClose: vi.fn(), onDone: vi.fn(), onConflict: vi.fn() };
  render(<EditNeedDialog {...props} />);
  return { ...props, user: userEvent.setup() };
}
async function save(user: ReturnType<typeof userEvent.setup>) {
  const input = await screen.findByLabelText('Requested');
  await user.clear(input);
  await user.type(input, '90');
  await user.click(screen.getByRole('button', { name: 'Save' }));
}

describe('EditNeedDialog', () => {
  beforeEach(() => mock.mockReset());

  it('shows the title and sends expectedVersion', async () => {
    mock.mockResolvedValue(response() as never);
    const { user, onDone, onClose } = setup();
    expect(await screen.findByText('Edit Oak Shelter Blankets need')).toBeInTheDocument();
    await save(user);
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Actionable changed 100 → 90. Note.'));
    expect(mock).toHaveBeenCalledWith('t', 'n1', { requested: 90, urgent: false, expectedVersion: 7 });
    expect(onClose).toHaveBeenCalled();
  });

  it('appends the overCommitted warning', async () => {
    mock.mockResolvedValue(response({ overCommitted: true }) as never);
    const { user, onDone } = setup();
    await save(user);
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(onDone.mock.calls[0]![0]).toBe(
      'Actionable changed 100 → 90. Note. Requested less than what is already promised. The coordinator must review cancellations; nothing was removed automatically.',
    );
  });

  it('uses "Saved." when actionable is unchanged', async () => {
    mock.mockResolvedValue(response({ impact: { previousActionable: 100, newActionable: 100, lockedCommitted: 0, note: 'Note.' } }) as never);
    const { user, onDone } = setup();
    await save(user);
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Saved. Note.'));
  });

  it.each(['VERSION_CONFLICT', 'NOT_FOUND'])('%s calls onConflict and closes', async (code) => {
    mock.mockRejectedValueOnce(new ApiError(code, 409, 'x'));
    const { user, onConflict, onClose } = setup();
    await save(user);
    await waitFor(() => expect(onConflict).toHaveBeenCalledWith(
      'This need was changed by someone else. Board refreshed — review before editing again.'));
    expect(onClose).toHaveBeenCalled();
  });

  it('shows other errors inline and stays open', async () => {
    mock.mockRejectedValueOnce(new ApiError('NETWORK', 0, 'Cannot reach the server.'));
    const { user, onClose } = setup();
    await save(user);
    expect(await screen.findByText('Cannot reach the server.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  describe('preview', () => {
    const open = (n: Partial<NeedView> = {}) => {
      render(<EditNeedDialog need={{ ...need, ...n }} shelterName="Oak Shelter" token="t" onClose={vi.fn()} onDone={vi.fn()} onConflict={vi.fn()} />);
      return userEvent.setup();
    };
    const type = async (u: ReturnType<typeof userEvent.setup>, v: string) => {
      const input = await screen.findByLabelText('Requested');
      await u.clear(input);
      if (v) await u.type(input, v);
    };

    it('shows current → projected and updates live', async () => {
      const u = open();
      expect(screen.getByText('Preview (estimate)')).toBeInTheDocument();
      expect(screen.getByText('Actionable stays 100')).toBeInTheDocument();
      await type(u, '80');
      expect(screen.getByText('Actionable: 100 → 80')).toBeInTheDocument();
      await type(u, '150');
      expect(screen.getByText('Actionable: 100 → 150')).toBeInTheDocument();
    });

    it('zero request and over-commit with committed warn', async () => {
      const u = open({ committed: 40, actionable: 60 });
      await type(u, '0');
      expect(screen.getByText('Actionable: 60 → 0')).toBeInTheDocument();
      expect(screen.getByText(/No bundle is cancelled automatically/)).toBeInTheDocument();
    });

    it('delivered-only over-commit warns', async () => {
      const u = open({ delivered: 30, requested: 50 });
      await type(u, '20');
      expect(screen.getByText(/No bundle is cancelled automatically/)).toBeInTheDocument();
    });

    it('no warning when request covers promised', async () => {
      const u = open({ committed: 40 });
      await type(u, '40');
      expect(screen.queryByText(/No bundle is cancelled/)).toBeNull();
    });

    it('urgent-only change explains priority', async () => {
      const u = open();
      await u.click(screen.getByRole('checkbox', { name: 'Urgent' }));
      expect(screen.getByText('Urgent priority will be turned on — it changes priority, not quantity.')).toBeInTheDocument();
      await u.click(screen.getByRole('checkbox', { name: 'Urgent' }));
      expect(screen.queryByText(/Urgent priority will be/)).toBeNull();
    });

    it('shows nothing for invalid values', async () => {
      const u = open();
      for (const v of ['', '-1', '1.5', '10001']) {
        await type(u, v);
        expect(screen.queryByText('Preview (estimate)')).toBeNull();
      }
    });
  });
});
