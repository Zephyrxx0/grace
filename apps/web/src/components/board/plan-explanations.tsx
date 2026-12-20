import type { PerShelterRow } from '@grace/contracts';
import { skuLabel } from '@/lib/format';
import type { Names } from './plan-bundles';

const WARNING_LABEL: Record<string, string> = {
  URGENT_UNMET: 'Urgent need still unmet',
  NO_STOCK: 'No stock',
  NO_ROUTE: 'No route',
};

const resolveId = (id: string, names: Names) => {
  const shelter = names.shelter(id);
  if (shelter !== id) return shelter;
  const point = names.point(id);
  return point !== id ? point : skuLabel(id);
};

export function humanizeWarning(raw: string, names: Names): string {
  const [code = raw, ...ids] = raw.split(':');
  const label = WARNING_LABEL[code];
  if (!label) return raw;
  return ids.length ? `${label} (${ids.map((id) => resolveId(id, names)).join(', ')})` : label;
}

export function WarningList({ warnings, names }: { warnings: string[]; names: Names }) {
  if (warnings.length === 0) return null;
  return (
    <ul aria-label="Warnings" className="list-disc pl-5 text-sm text-amber-900">
      {warnings.map((w) => <li key={w}>{humanizeWarning(w, names)}</li>)}
    </ul>
  );
}

export function ExplanationRows({ rows, names }: { rows: PerShelterRow[]; names: Names }) {
  return (
    <ul aria-label="Explanations" className="grid gap-3">
      {rows.map((r) => (
        <li key={`${r.shelterId}:${r.sku}`} className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
          <p className="font-medium">{names.shelter(r.shelterId)} · {skuLabel(r.sku)}</p>
          <p>{r.explanation}</p>
          {r.reasonCodes.length > 0 && <p className="text-xs text-muted-foreground">{r.reasonCodes.join(', ')}</p>}
          <p className="text-xs text-muted-foreground">
            {`requested ${r.requested} · delivered ${r.delivered} · committed ${r.committed} · actionable ${r.actionable} · proposed ${r.proposed} · unmet ${r.remainingUnmet}`}
          </p>
        </li>
      ))}
    </ul>
  );
}
