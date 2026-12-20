import type { NeedView, ShelterResponse } from '@grace/contracts';
import { skuLabel } from '@/lib/format';

type Props = { explanation: ShelterResponse['explanation']; needs: NeedView[]; revision: number };

export function ExplanationBlock({ explanation, needs }: Props) {
  if (!explanation) return <p className="text-sm text-muted-foreground">No plan has been proposed yet.</p>;
  const label = explanation.stale
    ? `A newer update exists; this explanation reflects the last plan at revision ${explanation.inputRevision}.`
    : `Plan ${explanation.effectiveStatus} · revision ${explanation.inputRevision}`;
  return (
    <div className="grid gap-3 text-sm">
      <p className="font-medium">{label}</p>
      {explanation.rows.map((row) => {
        const now = needs.find((n) => n.sku === row.sku);
        return (
          <section key={row.sku} className="grid gap-1">
            <h3 className="font-medium">{skuLabel(row.sku)}</h3>
            <p>{row.explanation}</p>
            <p className="text-xs text-muted-foreground">{row.reasonCodes.join(' · ')}</p>
            <p className="text-xs tabular-nums">
              {now ? `now: requested ${now.requested} · delivered ${now.delivered} · committed ${now.committed} · actionable ${now.actionable}` : 'now: —'}
              {` · proposed ${row.proposed} · unmet ${row.remainingUnmet}`}
            </p>
          </section>
        );
      })}
      <p className="text-xs text-muted-foreground">Policy: urgent needs first, then fair share; nearest collection point supplies.</p>
    </div>
  );
}
