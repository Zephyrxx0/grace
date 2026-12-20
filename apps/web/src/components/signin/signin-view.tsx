'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { PublicPersona } from '@grace/contracts';
import { ErrorBanner } from '@/components/common/error-banner';
import { LoadingRows } from '@/components/common/loading-rows';
import { Button } from '@/components/ui/button';
import { ApiError, getPersonas, signIn } from '@/lib/api';
import { clearSession, homeFor, setSession } from '@/lib/session';
import { useStoredSession } from '@/lib/use-session';
import { PersonaGroups } from './persona-groups';

type Load = { state: 'loading' } | { state: 'ready'; personas: PublicPersona[] } | { state: 'disabled' } | { state: 'error'; message: string };

async function loadPersonas(): Promise<Load> {
  try {
    return { state: 'ready', personas: (await getPersonas()).data };
  } catch (e) {
    const err = e as ApiError;
    return err.status === 404 ? { state: 'disabled' } : { state: 'error', message: err.message };
  }
}

function useDemoPersonas() {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  useEffect(() => {
    let cancelled = false;
    void loadPersonas().then((next) => !cancelled && setLoad(next));
    return () => { cancelled = true; };
  }, []);
  const retry = () => {
    setLoad({ state: 'loading' });
    void loadPersonas().then(setLoad);
  };
  return { load, retry };
}

export function SignInView() {
  const router = useRouter();
  const { load, retry } = useDemoPersonas();
  const existing = useStoredSession() ?? null;
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = async (personaId: string) => {
    setPendingId(personaId);
    setError(null);
    try {
      const { data } = await signIn(personaId);
      setSession({ token: data.token, persona: data.persona });
      router.push(homeFor(data.persona.role));
    } catch (e) {
      setError((e as ApiError).message);
      setPendingId(null);
    }
  };

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-semibold">Grace — Winter Blanket Run</h1>
        <p className="text-sm text-muted-foreground">
          Synthetic demo · all names, stock and distances are fictional. Pick a persona to explore.
        </p>
      </div>
      {existing && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border bg-card p-3">
          <span className="text-sm">Signed in as <strong>{existing.persona.displayName}</strong></span>
          <Button nativeButton={false} render={<Link href={homeFor(existing.persona.role)} />} size="sm">Continue</Button>
          <Button variant="outline" size="sm" onClick={clearSession}>Sign out</Button>
        </div>
      )}
      {error && <ErrorBanner message={error} />}
      {load.state === 'loading' && <LoadingRows rows={3} />}
      {load.state === 'error' && <ErrorBanner message={load.message} onRetry={retry} />}
      {load.state === 'disabled' && <p role="status">Demo sign-in is disabled for this deployment.</p>}
      {load.state === 'ready' && <PersonaGroups personas={load.personas} pendingId={pendingId} onSelect={choose} />}
    </main>
  );
}
