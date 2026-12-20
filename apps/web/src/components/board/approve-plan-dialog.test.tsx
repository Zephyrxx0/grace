import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApprovePlanDialog } from './approve-plan-dialog';
import { names, planFixture } from './plan-fixture';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, approvePlan: vi.fn() };
});
import { ApiError, approvePlan } from '@/lib/api';

const approve = vi.mocked(approvePlan);

function setup() {
  const ctx = { token: 't', busy: null, onBusy: vi.fn(), refresh: vi.fn().mockResolvedValue(undefined), notify: vi.fn(), names };
  const onClose = vi.fn();
  const onRegenerate = vi.fn();
  render(<ApprovePlanDialog draft={planFixture} revision={7} ctx={ctx} onClose={onClose} onRegenerate={onRegenerate} />);
  return { ctx, onClose, onRegenerate, user: userEvent.setup() };
}
const confirm = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Approve & create tasks' }));

describe('ApprovePlanDialog', () => {
  beforeEach(() => approve.mockReset());

  it('lists bundles, revision and the atomic copy', () => {
    setup();
    expect(screen.getByText('planning version 7')).toBeInTheDocument();
    expect(screen.getByText('#1 North Depot → Oak Shelter · 40 Blankets')).toBeInTheDocument();
    expect(screen.getByText(/Approving reserves stock and creates 6 pickup tasks\. This is atomic/)).toBeInTheDocument();
  });

  it('approves, closes, refreshes and notifies', async () => {
    approve.mockResolvedValueOnce({ data: { summary: { tasksCreated: 6 } } } as never);
    const { ctx, onClose, user } = setup();
    await confirm(user);
    await waitFor(() => expect(ctx.notify).toHaveBeenCalledWith({ kind: 'ok', message: 'Plan approved — 6 tasks created' }));
    expect(approve).toHaveBeenCalledWith('t', 'plan-1', { expectedRevision: 7 });
    expect(onClose).toHaveBeenCalled();
    expect(ctx.refresh).toHaveBeenCalledTimes(1);
    expect(ctx.onBusy.mock.calls).toEqual([['approve'], [null]]);
  });

  it('STALE_PLAN notifies a conflict with a Regenerate action', async () => {
    approve.mockRejectedValueOnce(new ApiError('STALE_PLAN', 409, 'stale', { currentRevision: 9 }));
    const { ctx, onClose, onRegenerate, user } = setup();
    await confirm(user);
    await waitFor(() => expect(ctx.notify).toHaveBeenCalledTimes(1));
    const notice = ctx.notify.mock.calls[0]![0];
    expect(notice.kind).toBe('conflict');
    expect(notice.message).toBe('Planning inputs changed (now revision 9). The old proposal was not committed. Generate a new proposal.');
    expect(notice.action.label).toBe('Regenerate');
    notice.action.run();
    expect(onRegenerate).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
    expect(ctx.refresh).toHaveBeenCalledTimes(1);
    expect(approve).toHaveBeenCalledTimes(1);
  });

  it('INVALID_TRANSITION notifies the server message and closes', async () => {
    approve.mockRejectedValueOnce(new ApiError('INVALID_TRANSITION', 409, 'Plan already approved.'));
    const { ctx, onClose, user } = setup();
    await confirm(user);
    await waitFor(() => expect(ctx.notify).toHaveBeenCalledWith({ kind: 'conflict', message: 'Plan already approved.' }));
    expect(onClose).toHaveBeenCalled();
    expect(ctx.refresh).toHaveBeenCalled();
  });

  it('EMPTY_PLAN uses fixed copy', async () => {
    approve.mockRejectedValueOnce(new ApiError('EMPTY_PLAN', 422, 'x'));
    const { ctx, user } = setup();
    await confirm(user);
    await waitFor(() => expect(ctx.notify).toHaveBeenCalledWith({ kind: 'conflict', message: 'Plan has no bundles to approve.' }));
  });

  it('shows other errors inline and stays open', async () => {
    approve.mockRejectedValueOnce(new ApiError('NETWORK', 0, 'Cannot reach the server.'));
    const { ctx, onClose, user } = setup();
    await confirm(user);
    expect(await screen.findByText('Cannot reach the server.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(ctx.notify).not.toHaveBeenCalled();
    expect(ctx.onBusy).toHaveBeenLastCalledWith(null);
  });
});
