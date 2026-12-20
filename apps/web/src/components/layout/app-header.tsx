'use client';

import { LogOut, Clock3 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { PublicPersona } from '@grace/contracts';
import { Button } from '@/components/ui/button';
import { clearSession } from '@/lib/session';
import { Brand } from './brand';
import { SyntheticBanner } from './synthetic-banner';

type Props = {
  title: string;
  persona: PublicPersona;
  revision?: number;
  updatedAt?: string | null;
};

const ROLE_LABEL = { COORDINATOR: 'Coordinator', SHELTER: 'Shelter operator', VOLUNTEER: 'Volunteer' } as const;

export function AppHeader({ title, persona, revision, updatedAt }: Props) {
  const router = useRouter();
  const signOut = () => {
    clearSession();
    router.replace('/');
  };
  const displayName = persona.displayName.replace(` (${ROLE_LABEL[persona.role]})`, '').replace(/ Shelter Operator$/, ' Shelter');
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('');
  return (
    <header className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-[1600px] items-center justify-between gap-3 px-4 lg:px-8">
        <div className="flex min-w-0 items-center gap-4">
          <Brand />
          <span aria-hidden="true" className="hidden h-7 w-px bg-border sm:block" />
          <div className="hidden min-w-0 sm:block">
            <p className="truncate text-sm font-semibold">{title}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {revision !== undefined && <span>Planning version {revision}</span>}
              {updatedAt && <><Clock3 className="size-3" aria-hidden="true" /><span>Updated {new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></>}
            </p>
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <span aria-hidden="true" className="hidden size-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-primary sm:grid">{initials}</span>
          <div className="min-w-0 text-sm">
            <p title={persona.displayName} className="max-w-[104px] truncate font-semibold sm:max-w-none">{displayName}</p>
            <p className="hidden text-xs text-muted-foreground sm:block">{ROLE_LABEL[persona.role]}</p>
          </div>
          <Button variant="ghost" size="sm" className="min-h-11 sm:min-h-8" onClick={signOut}><LogOut data-icon="inline-start" /><span>Sign out</span></Button>
        </div>
      </div>
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-3 border-t px-4 py-1 text-[11px] text-muted-foreground sm:hidden">
        <span>{ROLE_LABEL[persona.role]}{revision !== undefined && ` · Version ${revision}`}</span>
        {updatedAt && <span>Updated {new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
      </div>
      <SyntheticBanner />
    </header>
  );
}
