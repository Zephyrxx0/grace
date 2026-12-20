import type { VolunteerTaskView } from '@grace/contracts';

export type TaskGroup = {
  pointId: string;
  pointName: string;
  tasks: VolunteerTaskView[];
  /** Quantity per SKU, in order of first appearance. SKUs are never added together. */
  perSku: { sku: string; quantity: number }[];
  /** Sum of one-way proxy distances over tasks with a distance; null when none have one. */
  distanceKm: number | null;
  distancesMissing: boolean;
};

const round = (n: number) => Math.round(n * 100) / 100;

function summarize(pointId: string, pointName: string, tasks: VolunteerTaskView[]): TaskGroup {
  const bySku = new Map<string, number>();
  for (const t of tasks) bySku.set(t.sku, (bySku.get(t.sku) ?? 0) + t.quantity);
  const known = tasks.filter((t) => t.distanceKm !== null);
  const sum = known.reduce((a, t) => a + (t.distanceKm as number), 0);
  return {
    pointId, pointName, tasks,
    perSku: [...bySku].map(([sku, quantity]) => ({ sku, quantity })),
    distanceKm: known.length > 0 ? round(sum) : null,
    distancesMissing: known.length < tasks.length,
  };
}

/** Groups by pointId: group order by first appearance, task order preserved within each group. */
export function groupTasksByPoint(tasks: VolunteerTaskView[]): TaskGroup[] {
  const groups = new Map<string, VolunteerTaskView[]>();
  for (const t of tasks) groups.set(t.pointId, [...(groups.get(t.pointId) ?? []), t]);
  return [...groups].map(([id, list]) => summarize(id, list[0].pointName, list));
}
