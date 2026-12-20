import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NeedView, TaskView } from '@grace/contracts';
import { describe, expect, it, vi } from 'vitest';
import { ShelterTaskCard } from './shelter-task-card';

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, receiveTask: vi.fn() };
});

const base: TaskView = {
  taskId: 'k1', planId: 'p', index: 1, pointId: 'pt', pointName: 'Depot', shelterId: 's', shelterName: 'Oak',
  sku: 'blanket', quantity: 40, state: 'OPEN', receivedQty: 0, unresolvedQty: 0, version: 1, updatedAt: '2025-01-01T00:00:00Z',
};
const actions = { token: 't', refresh: vi.fn(async () => {}), notify: vi.fn() };
const show = (over: Partial<TaskView>) => render(<ShelterTaskCard task={{ ...base, ...over }} actions={actions} />);
const hasForm = () => screen.queryByRole('button', { name: 'Confirm receipt' }) !== null;

describe('ShelterTaskCard', () => {
  it('OPEN: route, qty and waiting text', () => {
    show({});
    expect(screen.getByText('Depot → Oak')).toBeInTheDocument();
    expect(screen.getByText('40 Blankets')).toBeInTheDocument();
    expect(screen.getByText('Waiting for a volunteer')).toBeInTheDocument();
    expect(screen.getByText('Claimed by: —')).toBeInTheDocument();
    expect(hasForm()).toBe(false);
  });

  it('CLAIMED shows the claimant', () => {
    show({ state: 'CLAIMED', claimedByName: 'Vera' });
    expect(screen.getByText('Claimed by Vera — not yet picked up')).toBeInTheDocument();
    expect(hasForm()).toBe(false);
  });

  it('PICKED_UP shows the receive form and pickup time', () => {
    show({ state: 'PICKED_UP', pickedUpAt: '2025-01-01T10:11:12' });
    expect(hasForm()).toBe(true);
    expect(screen.getByText('Picked up 10:11:12')).toBeInTheDocument();
  });

  it('PARTIALLY_RECEIVED with flag true shows the form', () => {
    show({ state: 'PARTIALLY_RECEIVED', receivedQty: 10, unresolvedQty: 30, remainingExpected: true });
    expect(hasForm()).toBe(true);
  });

  it('PARTIALLY_RECEIVED with flag false shows unresolved text, no form', () => {
    show({ state: 'PARTIALLY_RECEIVED', receivedQty: 35, unresolvedQty: 5, remainingExpected: false });
    expect(screen.getByText('received 35 of 40 · 5 unresolved custody — contact your coordinator.')).toBeInTheDocument();
    expect(hasForm()).toBe(false);
  });

  it('PARTIALLY_RECEIVED with null flag shows no form', () => {
    show({ state: 'PARTIALLY_RECEIVED', receivedQty: 10, remainingExpected: null });
    expect(hasForm()).toBe(false);
  });

  it('DELIVERED and CANCELLED are read-only', () => {
    show({ state: 'DELIVERED', receivedQty: 40 });
    expect(screen.getByText('Delivered — 40 of 40 received.')).toBeInTheDocument();
    expect(hasForm()).toBe(false);
  });

  it('CANCELLED shows the reason', () => {
    show({ state: 'CANCELLED', cancelReason: 'No stock', cancelledAt: '2025-01-01T09:00:00' });
    expect(screen.getByText(/Cancelled by coordinator/)).toHaveTextContent('No stock');
    expect(screen.getByText('Cancelled 09:00:00')).toBeInTheDocument();
  });

  it('passes need through so the receive form can estimate', async () => {
    const need: NeedView = {
      needId: 's__blanket', shelterId: 's', sku: 'blanket', requested: 100, delivered: 0, committed: 40, actionable: 60,
      urgent: false, overCommitted: false, version: 1, updatedAt: '2025-01-01T00:00:00Z',
    };
    const { rerender } = render(<ShelterTaskCard task={{ ...base, state: 'PICKED_UP' }} actions={actions} need={need} />);
    expect(screen.getByText(/Enter a valid quantity and choose/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'No' }));
    expect(screen.getByText('unmet need after: 60')).toBeInTheDocument();
    rerender(<ShelterTaskCard task={{ ...base, state: 'PICKED_UP' }} actions={actions} />);
    expect(screen.queryByText(/unmet need after/)).toBeNull();
  });
});
