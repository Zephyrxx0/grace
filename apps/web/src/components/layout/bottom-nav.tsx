import { cn } from '@/lib/utils';
import type { NavLink } from './workspace-nav';

type Props = { links: readonly NavLink[]; active?: string; ready: boolean; onSelect: (id: string) => void };

export function BottomNav({ links, active, ready, onSelect }: Props) {
  return (
    <nav aria-label="Workspace sections (mobile)" className="bottom-nav-safe fixed inset-x-0 bottom-0 z-30 border-t bg-background lg:hidden">
      <ul className="flex">
        {links.map(({ id, label, shortLabel, icon: Icon }) => {
          const isActive = active === id;
          return (
            <li key={id} className="min-w-0 flex-1">
              <a href={ready ? `#${id}` : undefined} aria-disabled={!ready || undefined} aria-current={isActive ? 'location' : undefined}
                onClick={() => ready && onSelect(id)}
                className={cn('relative flex min-h-14 min-w-11 flex-col items-center justify-center gap-0.5 px-1 text-[11px] leading-tight font-medium text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring', isActive && 'font-bold text-primary', !ready && 'pointer-events-none opacity-50')}>
                <span aria-hidden="true" className={cn('bottom-nav-indicator absolute inset-x-3 top-0 h-0.5 rounded-full bg-primary opacity-0 transition-opacity', isActive && 'opacity-100')} />
                <Icon className="size-5" aria-hidden="true" />
                <span className={cn('max-w-full truncate', isActive && 'underline underline-offset-4')}>{shortLabel ?? label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
