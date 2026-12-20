import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlanView } from '@grace/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProposalPanel } from './proposal-panel';
import { boardPoints, boardShelters, names, planFixture } from './plan-fixture';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, generatePlan: vi.fn() };
});
import { ApiError, generatePlan } from '@/lib/api';

const gen = vi.mocked(generatePlan);
const campaign = { id: 'c', name: 'C', state: 'ACTIVE', revision: 7, bundleCapacity: 100, asOf: '2025-01-01T10:00:00.000Z' };

function setup(draft: PlanView | null, rev = 7, approved: PlanView | null = null, busy: string | null = null) {
  const calls: string[] = [];
  const ctx = {
    token: 't', busy, onBusy: vi.fn((op: string | null) => void calls.push(`busy:${op}`)),
    refresh: vi.fn(async () => void calls.push('refresh')), notify: vi.fn(() => void calls.push('notify')), names,
  };
  render(<ProposalPanel draft={draft} approved={approved} campaign={{ ...campaign, revision: rev }} points={boardPoints} shelters={boardShelters} ctx={ctx} />);
  return { ctx, calls, user: userEvent.setup() };
}

describe('ProposalPanel', () => {
  beforeEach(() => gen.mockReset());

  it('shows the empty state', () => {
    setup(null);
    expect(screen.getByText('Generate a proposal from current stock and needs.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate proposal' })).toBeEnabled();
  });

  it('shows the last approved line when only approved exists', () => {
    setup(null, 7, { ...planFixture, approvedAt: '2025-01-01T10:20:30.000Z' });
    expect(screen.getByText(/Last approved plan: 6 bundles · approved \d\d:\d\d:\d\d/)).toBeInTheDocument();
  });

  it('renders a DRAFT with bundles, per-SKU metrics, explanations and humanized warnings', () => {
    setup(planFixture);
    expect(screen.getByText('DRAFT')).toBeInTheDocument();
    expect(screen.getByText(/Input revision 7 · current revision 7/)).toBeInTheDocument();
    expect(screen.getByText('#3 South Depot → Pine Shelter · 20 Blankets')).toBeInTheDocument();
    expect(screen.getAllByText('Proposed coverage')).toHaveLength(2);
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.getAllByText('Estimated one-way km (proxy)')).toHaveLength(2);
    expect(screen.getByText('Pine Shelter gets 20 of 40 blankets because stock is limited.')).toBeInTheDocument();
    expect(screen.getByText(/requested 50 · delivered 0 · committed 10 · actionable 40 · proposed 20 · unmet 20/)).toBeInTheDocument();
    const warnings = within(screen.getByRole('list', { name: 'Warnings' }));
    expect(warnings.getByText('Urgent need still unmet (Pine Shelter, Blankets)')).toBeInTheDocument();
    expect(warnings.getByText('No stock (Jackets)')).toBeInTheDocument();
    expect(warnings.getByText('FOO_BAR')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve plan' })).toBeEnabled();
  });

  it('flags a stale draft and disables approve', () => {
    setup(planFixture, 9);
    expect(screen.getByText('STALE — regenerate')).toBeInTheDocument();
    expect(screen.getByText('Planning inputs changed (revision 7 → 9). Generate a new proposal before approving.')).toBeInTheDocument();
    expect(screen.getByText('Stale — regenerate first')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve plan' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Regenerate' })).toBeEnabled();
  });

  it('disables approve for a zero-bundle plan with a hint', () => {
    setup({ ...planFixture, bundles: [], transfers: [] });
    expect(screen.getByText(/No bundles to approve — all actionable needs are covered/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve plan' })).toBeDisabled();
  });

  it('generates once, then refreshes and notifies, while marking busy', async () => {
    gen.mockResolvedValueOnce({ data: planFixture } as never);
    const { ctx, calls, user } = setup(planFixture);
    await user.click(screen.getByRole('button', { name: 'Regenerate' }));
    await waitFor(() => expect(calls).toEqual(['busy:generate', 'refresh', 'notify', 'busy:null']));
    expect(gen).toHaveBeenCalledTimes(1);
    expect(gen).toHaveBeenCalledWith('t', {});
    expect(ctx.notify).toHaveBeenCalledWith({ kind: 'ok', message: 'Draft generated from revision 7.' });
  });

  it('reports PLAN_TOO_LARGE as a conflict', async () => {
    gen.mockRejectedValueOnce(new ApiError('PLAN_TOO_LARGE', 422, 'Plan exceeds capacity.'));
    const { ctx, user } = setup(null);
    await user.click(screen.getByRole('button', { name: 'Generate proposal' }));
    await waitFor(() => expect(ctx.notify).toHaveBeenCalledWith({ kind: 'conflict', message: 'Plan exceeds capacity.' }));
    expect(ctx.refresh).not.toHaveBeenCalled();
    expect(ctx.onBusy).toHaveBeenLastCalledWith(null);
  });

  it('shows Generating… and disables buttons while busy', () => {
    setup(planFixture, 7, null, 'generate');
    expect(screen.getByRole('button', { name: 'Generating…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Approve plan' })).toBeDisabled();
  });
});
