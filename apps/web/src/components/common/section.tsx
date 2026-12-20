import type { ReactNode } from 'react';

type Props = { id: string; title: string; action?: ReactNode; children: ReactNode };

export function Section({ id, title, action, children }: Props) {
  return (
    <section aria-labelledby={`${id}-title`} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
