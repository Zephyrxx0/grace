import type { SkuSummary } from '@grace/contracts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatPermille, skuLabel } from '@/lib/format';

function rows(s: SkuSummary): [string, string | number][] {
  return [
    ['Available', s.available],
    ['Reserved', s.reserved],
    ['In transit', s.inTransit],
    ['Delivered', s.delivered],
    ['Requested', s.requested],
    ['Committed', s.committed],
    ['Unmet', s.actionable],
    ['Coverage', formatPermille(s.minCoveragePermille)],
  ];
}

export function MetricStrip({ summary }: { summary: SkuSummary[] }) {
  return (
    <section aria-label="Totals by SKU" className="space-y-2">
      <div className="grid gap-4 sm:grid-cols-2">
        {summary.map((s) => (
          <Card key={s.sku} data-testid={`metric-${s.sku}`}>
            <CardHeader>
              <CardTitle>{skuLabel(s.sku)}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                {rows(s).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-medium tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Unmet = still needed after delivered and promised units (requested − delivered − committed, never below 0).
      </p>
    </section>
  );
}
