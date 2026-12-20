'use client';

import { useRouter } from 'next/navigation';
import type { PublicPersona } from '@grace/contracts';
import { Button } from '@/components/ui/button';
import { clearSession } from '@/lib/session';

type Props = {
  title: string;
  persona: PublicPersona;
  revision?: number;
  updatedAt?: string | null;
};

const ROLE_LABEL = { COORDINATOR: 'Coordinator', SHELTER: 'Shelter operator', VOLUNTEER: 'Volunteer' } as const;

/** Sticky top bar: campaign, planning version, last update, who is signed in, sign out. */
export function AppHeader({ title, persona, revision, updatedAt }: Props) {
  const router = useRouter();
  const signOut = () => {
    clearSession();
    router.replace('/');
  };
  return (
    <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div>
          <h1 className="text-lg font-semibold leading-tight">{title}</h1>
          <p className="text-xs text-muted-foreground">
            {revision !== undefined && <>Planning version {revision}</>}
            {updatedAt && <> · updated {new Date(updatedAt).toLocaleTimeString()}</>}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right text-sm">
            <p className="font-medium">{persona.displayName}</p>
            <p className="text-xs text-muted-foreground">{ROLE_LABEL[persona.role]}</p>
          </div>
          <Button variant="outline" size="sm" onClick={signOut}>Sign out</Button>
        </div>
      </div>
    </header>
  );
}
