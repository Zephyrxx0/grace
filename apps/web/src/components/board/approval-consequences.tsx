import { skuLabel } from '@/lib/format';
import type { ApprovalSummary } from './approval-summary';
import type { Names } from './plan-bundles';

/** "If approved" projection from current board balances plus the draft bundles. */
export function ApprovalConsequences({ summary, names }: { summary: ApprovalSummary; names: Names }) {
  const { taskCount, sources, needs } = summary;
  if (taskCount === 0) return null;
  return (
    <section aria-label="If approved" className="grid gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
      <h3 className="font-medium">If approved</h3>
      <p>{taskCount} open pickup tasks will be created</p>
      <ul aria-label="Stock sources" className="grid gap-1">
        {sources.map((r) => (
          <li key={`${r.pointId}-${r.sku}`}>
            {names.point(r.pointId)} · {skuLabel(r.sku)}: available {r.availableBefore} → {r.availableAfter}, reserved {r.reservedBefore} → {r.reservedAfter}
            {r.insufficient && <span role="alert" className="block text-destructive">Not enough available stock for this plan — approval will be refused</span>}
          </li>
        ))}
      </ul>
      <ul aria-label="Shelter needs" className="grid gap-1">
        {needs.map((r) => (
          <li key={`${r.shelterId}-${r.sku}`}>
            {names.shelter(r.shelterId)} · {skuLabel(r.sku)}: promised (committed) {r.committedBefore} → {r.committedAfter}, still needed {r.actionableBefore} → {r.actionableAfter}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">Approval reserves stock and creates open pickup tasks. Nothing is delivered until a shelter confirms receipt.</p>
    </section>
  );
}
