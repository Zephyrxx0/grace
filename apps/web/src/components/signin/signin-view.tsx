'use client';

import Link from 'next/link';
import { ArrowDown, House, Package, Truck } from 'lucide-react';
import { Brand } from '@/components/layout/brand';
import { SyntheticBanner } from '@/components/layout/synthetic-banner';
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
    <>
      <SyntheticBanner />
      <main id="main-content" className="mx-auto grid min-h-[calc(100dvh-30px)] max-w-[1440px] gap-8 p-4 sm:p-7 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14 lg:p-10">
        <section className="flex flex-col justify-between gap-7 rounded-2xl bg-primary p-6 text-primary-foreground sm:p-10 lg:sticky lg:top-8 lg:h-[calc(100dvh-110px)] lg:min-h-[640px]">
          <div className="flex flex-col gap-5 sm:gap-8">
            <Brand inverse />
            <div>
              <p className="mb-3 text-sm font-medium text-white/65">Winter Blanket Run</p>
              <h1 className="max-w-sm text-3xl leading-[1.08] font-semibold tracking-[-0.045em] sm:text-5xl">Coordinate supplies.<br />Deliver care.</h1>
              <p className="mt-4 max-w-sm text-sm sm:text-base leading-relaxed text-white/70">Manage donations, match supplies to shelter needs, and track every delivery in one workspace.</p>
            </div>
          </div>
          <div className="hidden max-w-sm flex-col gap-2 lg:flex" aria-label="Distribution workflow">
            {[{ icon: Package, label: 'Collection points', text: 'Receive donated supplies' }, { icon: Truck, label: 'Volunteer deliveries', text: 'Pick up allocated bundles' }, { icon: House, label: 'Shelters', text: 'Confirm received supplies' }].map(({ icon: Icon, label, text }, index) => <div key={label}>
              {index > 0 && <ArrowDown className="ml-5 my-1 size-4 text-white/50" aria-hidden="true" />}
              <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/5 p-3"><span className="grid size-9 place-items-center rounded-lg bg-white/10"><Icon className="size-5" aria-hidden="true" /></span><div><p className="text-sm font-medium">{label}</p><p className="text-xs text-white/65">{text}</p></div></div>
            </div>)}
          </div>
        </section>
        <section className="mx-auto flex w-full max-w-xl flex-col justify-center gap-5 pb-6 lg:py-6">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">Choose your workspace</h2>
            <p className="mt-2 text-sm text-muted-foreground">Select a demo persona to continue to their workspace.</p>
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
        </section>
      </main>
    </>
  );
}
