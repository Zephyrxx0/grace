import type { MovementType, MovementView } from '@grace/contracts';

export type ActivitySort = 'newest' | 'oldest' | 'quantity';
export type ActivityFilters = { type: MovementType | 'all'; pointId: string; shelterId: string; sku: string };

export const DEFAULT_ACTIVITY_FILTERS: ActivityFilters = { type: 'all', pointId: 'all', shelterId: 'all', sku: 'all' };
export const DEFAULT_ACTIVITY_SORT: ActivitySort = 'newest';
export const ACTIVITY_SORT_LABEL: Record<ActivitySort, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  quantity: 'Quantity (high to low)',
};

export const isDefaultActivityView = (f: ActivityFilters, sort: ActivitySort) =>
  Object.values(f).every((v) => v === 'all') && sort === DEFAULT_ACTIVITY_SORT;

export function filterMovements(list: readonly MovementView[], f: Partial<ActivityFilters> = {}): MovementView[] {
  const { type = 'all', pointId = 'all', shelterId = 'all', sku = 'all' } = f;
  return list.filter(
    (m) =>
      (type === 'all' || m.type === type) &&
      (pointId === 'all' || m.pointId === pointId) &&
      (shelterId === 'all' || m.shelterId === shelterId) &&
      (sku === 'all' || m.sku === sku),
  );
}

const time = (m: MovementView) => Date.parse(m.occurredAt) || 0;

export function sortMovements(list: readonly MovementView[], sort: ActivitySort = DEFAULT_ACTIVITY_SORT): MovementView[] {
  const primary: Record<ActivitySort, (a: MovementView, b: MovementView) => number> = {
    newest: (a, b) => time(b) - time(a),
    oldest: (a, b) => time(a) - time(b),
    quantity: (a, b) => b.quantity - a.quantity,
  };
  // Ties fall back to newest-first time (the API order), then movementId, regardless of direction.
  const tie = (a: MovementView, b: MovementView) => time(b) - time(a) || a.movementId.localeCompare(b.movementId);
  return [...list].sort((a, b) => primary[sort](a, b) || tie(a, b));
}
