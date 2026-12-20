import type { SkuSummary } from '@grace/contracts';
import { Layers, Shirt } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardAction } from '@/components/ui/card';
import { formatPermille, skuLabel } from '@/lib/format';

const DEMAND_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'];

function DemandBreakdown({ summary: s }: { summary: SkuSummary }) {
  const segments = [
    { label: 'Delivered', value: s.delivered },
    { label: 'Promised (committed)', value: s.committed },
    { label: 'Unmet', value: s.actionable },
  ];
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">Demand breakdown</span>
        <span className="text-xs tabular-nums text-muted-foreground">{s.requested} requested</span>
      </div>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        {segments.map((segment, index) => segment.value > 0 && (
          <div key={segment.label} style={{ width: `${segment.value / total * 100}%`, backgroundColor: DEMAND_COLORS[index] }} />
        ))}
      </div>
      <dl className="grid grid-cols-3 gap-2">
        {segments.map((segment, index) => (
          <div key={segment.label}>
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: DEMAND_COLORS[index] }} />{segment.label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums tracking-tight">{segment.value}</dd>
          </div>
        ))}
      </dl>
      {total > s.requested && <p className="text-xs text-muted-foreground">Delivered and committed units exceed some recorded requests.</p>}
    </div>
  );
}

export function MetricStrip({ summary }: { summary: SkuSummary[] }) {
  return (
    <section aria-label="Totals by SKU" className="flex flex-col gap-3">
      <div className="grid gap-4 md:grid-cols-2">
        {summary.map((s) => {
          const Icon = s.sku === 'jacket' ? Shirt : Layers;
          return (
            <Card key={s.sku} data-testid={`metric-${s.sku}`} className="metric-card overflow-hidden">
              <CardHeader>
                <CardTitle className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-lg bg-secondary text-primary"><Icon className="size-5" aria-hidden="true" /></span>{skuLabel(s.sku)}</CardTitle>
                <CardAction><dl className="text-right"><dt className="text-xs text-muted-foreground">Coverage</dt><dd className="text-lg font-semibold tabular-nums">{formatPermille(s.minCoveragePermille)}</dd></dl></CardAction>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <dl className="grid grid-cols-3 gap-3 rounded-lg bg-secondary/70 p-4 sm:p-5">
                  <div><dt className="text-xs font-medium text-muted-foreground">Available</dt><dd className="mt-1 text-3xl leading-none font-semibold tabular-nums tracking-tight">{s.available}</dd></div>
                  <div><dt className="text-xs font-medium text-muted-foreground">Reserved</dt><dd className="mt-1.5 text-xl font-semibold tabular-nums">{s.reserved}</dd></div>
                  <div><dt className="text-xs font-medium text-muted-foreground">In transit</dt><dd className="mt-1.5 text-xl font-semibold tabular-nums">{s.inTransit}</dd></div>
                </dl>
                <DemandBreakdown summary={s} />
                {s.urgentActionable > 0 && <p className="border-t pt-3 text-xs font-medium text-[var(--demo-fg)]">{s.urgentActionable} units urgently needed</p>}
              </CardContent>
            </Card>
          );
        })}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">Unmet = still needed after delivered and promised units. Coverage is the lowest coverage among shelters requesting this item.</p>
    </section>
  );
}
