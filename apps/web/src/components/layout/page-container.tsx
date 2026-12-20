'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Activity, ClipboardList, House, LayoutDashboard, Package, Route, Truck, Info, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SyntheticBanner } from './synthetic-banner';

const NAVIGATION = {
  coordinator: [
    { id: 'summary', label: 'Overview', icon: LayoutDashboard },
    { id: 'points', label: 'Collection points', icon: Package },
    { id: 'needs', label: 'Shelters & needs', icon: House },
    { id: 'proposal', label: 'Proposal', icon: ClipboardList },
    { id: 'tasks', label: 'Delivery tasks', icon: Truck },
    { id: 'activity', label: 'Activity', icon: Activity },
  ],
  shelter: [
    { id: 'needs', label: 'Your needs', icon: Package },
    { id: 'incoming', label: 'Incoming bundles', icon: Truck },
    { id: 'why', label: 'Allocation details', icon: Info },
  ],
  volunteer: [
    { id: 'open', label: 'Available bundles', icon: Route },
    { id: 'mine', label: 'My tasks', icon: Truck },
  ],
} satisfies Record<string, { id: string; label: string; icon: LucideIcon }[]>;

type Workspace = keyof typeof NAVIGATION;

type Props = { children: ReactNode; workspace?: Workspace; title?: string; description?: string; action?: ReactNode; ready?: boolean };

export function PageContainer({ children, workspace, title, description, action, ready = true }: Props) {
  const links = workspace ? NAVIGATION[workspace] : undefined;
  const [active, setActive] = useState(links?.[0].id);

  useEffect(() => {
    if (!links || !ready) return;
    const update = () => {
      const threshold = window.innerWidth < 640 ? 190 : 150;
      const current = [...links].reverse().find(({ id }) => {
        const element = document.getElementById(id);
        return element && element.getBoundingClientRect().top <= threshold;
      });
      const atBottom = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      setActive(atBottom ? links[links.length - 1].id : current?.id ?? links[0].id);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [links, ready]);

  if (!workspace || !links) return <><SyntheticBanner /><main id="main-content" className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">{children}</main></>;

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-6rem)] max-w-[1600px] grid-cols-[minmax(0,1fr)] lg:grid-cols-[224px_minmax(0,1fr)]">
      <aside className="sticky top-[122px] sm:top-[94px] z-10 min-w-0 self-start border-b bg-background lg:top-[94px] lg:min-h-[calc(100dvh-92px)] lg:border-r lg:border-b-0 lg:px-3 lg:py-7">
        <p className="mb-3 hidden px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase lg:block">Workspace</p>
        <nav aria-label="Workspace sections" className="flex gap-1 overflow-x-auto overscroll-x-contain px-3 py-2 [scrollbar-width:thin] lg:flex-col lg:overflow-visible lg:p-0">
          {links.map(({ id, label, icon: Icon }) => (
            <a key={id} href={ready ? `#${id}` : undefined} aria-disabled={!ready || undefined} onClick={() => ready && setActive(id)} aria-current={active === id ? 'location' : undefined}
              className={cn('flex min-h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring', active === id && 'bg-secondary text-primary font-semibold', !ready && 'pointer-events-none opacity-50')}>
              <Icon className="size-[17px]" aria-hidden="true" />{label}
            </a>
          ))}
        </nav>
      </aside>
      <main id="main-content" className="min-w-0 px-4 py-6 sm:px-7 lg:px-9 lg:py-9">
        <div className={cn('mx-auto flex flex-col gap-8', workspace === 'coordinator' ? 'max-w-[1200px]' : 'max-w-4xl')}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">{title}</h1>
              {description && <p className="mt-2 text-sm text-muted-foreground sm:text-base">{description}</p>}
            </div>
            {action}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
