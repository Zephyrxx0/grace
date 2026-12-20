import type { ReactNode } from 'react';

type Props = { id: string; title: string; action?: ReactNode; children: ReactNode; description?: string };

export function Section({ id, title, action, children, description }: Props) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex min-w-0 scroll-mt-48 sm:scroll-mt-40 flex-col gap-4 lg:scroll-mt-28">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={`${id}-title`} className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h2>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
