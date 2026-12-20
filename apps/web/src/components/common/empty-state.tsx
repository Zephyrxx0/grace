import { Inbox } from 'lucide-react';

export function EmptyState({ title, body }: { title: string; body?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card px-5 py-9 text-center">
      <span className="mb-1 grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground"><Inbox className="size-6" aria-hidden="true" /></span>
      <p className="font-semibold">{title}</p>
      {body && <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{body}</p>}
    </div>
  );
}
