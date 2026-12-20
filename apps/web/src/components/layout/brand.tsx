import { HeartHandshake } from 'lucide-react';

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <span className={inverse ? "grid size-9 place-items-center rounded-xl bg-white/15 text-white" : "grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground"}>
        <HeartHandshake className="size-5" aria-hidden="true" />
      </span>
      <span className="text-xl font-semibold tracking-tight">grace<span className="text-[var(--warm-accent)]">.</span></span>
    </div>
  );
}
