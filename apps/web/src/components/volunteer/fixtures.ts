import type { VolunteerTaskView } from '@grace/contracts';
import { vi } from 'vitest';
import type { PageActions } from '@/components/common/page-actions';

export const makeTask = (over: Partial<VolunteerTaskView> = {}): VolunteerTaskView => ({
  taskId: 'task-1', planId: 'plan-1', index: 1, pointId: 'p1', pointName: 'North Depot', shelterId: 's1',
  shelterName: 'Oak Shelter', sku: 'blanket', quantity: 40, state: 'OPEN', receivedQty: 0, unresolvedQty: 0,
  version: 7, updatedAt: '2025-01-01T10:00:00.000Z', distanceKm: 3.2, ...over,
});

export function makeActions() {
  const calls: string[] = [];
  const actions: PageActions = {
    token: 'tok',
    refresh: vi.fn(async () => void calls.push('refresh')),
    notify: vi.fn(() => void calls.push('notify')),
  };
  return { actions, calls };
}
