import type { PlanView, SkuMetrics } from '@grace/contracts';
import { formatPermille, skuLabel } from '@/lib/format';
import { BundleList, type Names } from './plan-bundles';
import { RouteSchematic } from './route-schematic';
import { ExplanationRows, WarningList } from './plan-explanations';

function MetricsCard({ m }: { m: SkuMetrics }) {
  return (
    <div className="rounded-lg border bg-muted/40 p-4 text-sm">
      <p className="font-medium">{skuLabel(m.sku)}</p>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 tabular-nums">
        <dt className="text-muted-foreground">Proposed</dt><dd>{m.proposed}</dd>
        <dt className="text-muted-foreground">Remaining unmet</dt><dd>{m.remainingUnmet}</dd>
        <dt className="text-muted-foreground">Proposed coverage</dt><dd>{formatPermille(m.proposedMinCoveragePermille)}</dd>
        <dt className="text-muted-foreground">Bundles</dt><dd>{m.bundles}</dd>
        <dt className="text-muted-foreground">Estimated one-way km (proxy)</dt><dd>{m.estimatedKm}</dd>
      </dl>
    </div>
  );
}

/** Read-only rendering of a proposal. Metrics stay per SKU; SKUs are never combined. */
export function PlanDetails({ plan, names }: { plan: PlanView; names: Names }) {
  return (
    <div className="grid gap-4">
      <RouteSchematic plan={plan} names={names} />
      <BundleList bundles={plan.bundles} names={names} />
      <div className="grid gap-3 sm:grid-cols-2">
        {plan.metricsBySku.map((m) => <MetricsCard key={m.sku} m={m} />)}
      </div>
      <ExplanationRows rows={plan.perShelter} names={names} />
      <WarningList warnings={plan.warnings} names={names} />
    </div>
  );
}
