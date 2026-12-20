import type { TaskState, TaskView } from '@grace/contracts';

export type TaskSort = 'bundle' | 'route' | 'quantity' | 'updated';
export type TaskFilters = { state: TaskState | 'all'; shelterId: string; sku: string };
export type TaskNames = { point: (id: string) => string; shelter: (id: string) => string };

export const DEFAULT_TASK_FILTERS: TaskFilters = { state: 'all', shelterId: 'all', sku: 'all' };
export const DEFAULT_TASK_SORT: TaskSort = 'bundle';
export const TASK_SORT_LABEL: Record<TaskSort, string> = {
  bundle: 'Bundle order',
  route: 'Route',
  quantity: 'Quantity (high to low)',
  updated: 'Recently updated',
};

export const isDefaultTaskView = (f: TaskFilters, sort: TaskSort) =>
  f.state === 'all' && f.shelterId === 'all' && f.sku === 'all' && sort === DEFAULT_TASK_SORT;

export function filterTasks(tasks: readonly TaskView[], f: Partial<TaskFilters> = {}): TaskView[] {
  const { state = 'all', shelterId = 'all', sku = 'all' } = f;
  return tasks.filter(
    (t) => (state === 'all' || t.state === state) && (shelterId === 'all' || t.shelterId === shelterId) && (sku === 'all' || t.sku === sku),
  );
}

const byBundle = (a: TaskView, b: TaskView) => a.index - b.index || a.taskId.localeCompare(b.taskId);
const time = (t: TaskView) => Date.parse(t.updatedAt) || 0;

export function sortTasks(tasks: readonly TaskView[], sort: TaskSort = DEFAULT_TASK_SORT, names?: TaskNames): TaskView[] {
  const point = (t: TaskView) => names?.point(t.pointId) ?? t.pointName;
  const shelter = (t: TaskView) => names?.shelter(t.shelterId) ?? t.shelterName;
  const primary: Record<TaskSort, (a: TaskView, b: TaskView) => number> = {
    bundle: () => 0,
    route: (a, b) => point(a).localeCompare(point(b)) || shelter(a).localeCompare(shelter(b)),
    quantity: (a, b) => b.quantity - a.quantity,
    updated: (a, b) => time(b) - time(a),
  };
  return [...tasks].sort((a, b) => primary[sort](a, b) || byBundle(a, b));
}
