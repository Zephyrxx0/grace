import { needCoverage } from '@/lib/coverage';

type Props = { label: string; requested: number; delivered: number; committed: number };

/** Capped bar plus truthful text; the text carries the meaning, not the colour. */
export function CoverageBar({ label, requested, delivered, committed }: Props) {
  const c = needCoverage({ requested, delivered, committed });
  if (c.kind === 'none') return <span className="text-xs text-muted-foreground">No request</span>;
  return (
    <div className="grid min-w-28 gap-1">
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={c.percent}
        aria-valuetext={`${c.covered} of ${c.requested} promised or delivered`}
        className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full max-w-full bg-amber-500" style={{ width: `${c.percent}%` }} />
      </div>
      <span className="text-xs tabular-nums text-muted-foreground">{`${c.covered} of ${c.requested} promised or delivered`}</span>
    </div>
  );
}
