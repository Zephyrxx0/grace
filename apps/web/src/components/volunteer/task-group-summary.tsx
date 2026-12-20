import { skuLabel } from '@/lib/format';
import type { TaskGroup } from './group-tasks';

export function TaskGroupSummary({ group }: { group: TaskGroup }) {
  const n = group.tasks.length;
  const parts = [`${n} ${n === 1 ? 'bundle' : 'bundles'}`, ...group.perSku.map((s) => `${s.quantity} ${skuLabel(s.sku)}`)];
  return (
    <div className="grid gap-0.5 text-sm text-muted-foreground">
      <p>{parts.join(' · ')}</p>
      {group.distanceKm !== null && <p>{`Sum of one-way proxy distances: ${group.distanceKm} km (not a planned route or round trip)`}</p>}
      {group.distancesMissing && <p>some distances unavailable</p>}
    </div>
  );
}
