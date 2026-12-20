import { FlaskConical } from 'lucide-react';

export function SyntheticBanner() {
  return (
    <div role="status" className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 border-t border-[var(--demo-border)] bg-[var(--demo-bg)] px-3 py-1.5 text-center text-[11px] text-[var(--demo-fg)]">
      <span className="inline-flex items-center gap-1.5 font-semibold tracking-wide"><FlaskConical className="size-3" aria-hidden="true" /> SYNTHETIC DEMO</span>
      <span>No real people, stock or locations.</span>
    </div>
  );
}
