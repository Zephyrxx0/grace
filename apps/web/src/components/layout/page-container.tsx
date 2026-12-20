'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { BottomNav } from './bottom-nav';
import { SyntheticBanner } from './synthetic-banner';
import { NAVIGATION, useActiveSection, type Workspace } from './workspace-nav';

type Props = { children: ReactNode; workspace?: Workspace; title?: string; description?: string; action?: ReactNode; ready?: boolean };

export function PageContainer({ children, workspace, title, description, action, ready = true }: Props) {
  const links = workspace ? NAVIGATION[workspace] : undefined;
  const [active, setActive] = useActiveSection(links, ready);

  if (!workspace || !links) return <><SyntheticBanner /><main id="main-content" className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">{children}</main></>;

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-6rem)] max-w-[1600px] grid-cols-[minmax(0,1fr)] lg:grid-cols-[224px_minmax(0,1fr)]">
      <aside className="hidden lg:block sticky top-[122px] sm:top-[94px] z-10 min-w-0 self-start border-b bg-background lg:top-[94px] lg:min-h-[calc(100dvh-92px)] lg:border-r lg:border-b-0 lg:px-4 lg:py-8">
        <p className="mb-4 hidden px-3 text-[10px] font-bold tracking-[0.16em] text-muted-foreground uppercase lg:block">Workspace</p>
        <nav aria-label="Workspace sections" className="flex gap-1 overflow-x-auto overscroll-x-contain px-3 py-2 [scrollbar-width:thin] lg:flex-col lg:overflow-visible lg:p-0">
          {links.map(({ id, label, icon: Icon }) => (
            <a key={id} href={ready ? `#${id}` : undefined} aria-disabled={!ready || undefined} onClick={() => ready && setActive(id)} aria-current={active === id ? 'location' : undefined}
              className={cn('flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring', active === id && 'bg-primary text-primary-foreground font-semibold hover:bg-primary hover:text-primary-foreground', !ready && 'pointer-events-none opacity-50')}>
              <Icon className="size-[17px]" aria-hidden="true" />{label}
            </a>
          ))}
        </nav>
      </aside>
      <main id="main-content" className="min-w-0 px-4 py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-7 lg:px-9 lg:py-9">
        <div className={cn('mx-auto flex flex-col gap-10', workspace === 'coordinator' ? 'max-w-[1200px]' : 'max-w-4xl')}>
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-7">
            <div className="min-w-0">
              <h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">{title}</h1>
              {description && <p className="mt-2 text-sm text-muted-foreground sm:text-base">{description}</p>}
            </div>
            {action}
          </div>
          {children}
        </div>
      </main>
      <BottomNav links={links} active={active} ready={ready} onSelect={setActive} />
    </div>
  );
}
