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
      <main id="main-content" className="mx-auto grid min-h-[calc(100dvh-30px)] max-w-[1600px] gap-8 p-4 sm:p-6 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16 lg:p-8">
        <section className="signin-intro relative isolate flex overflow-hidden flex-col justify-between gap-12 rounded-2xl bg-primary p-7 text-primary-foreground sm:p-12 lg:sticky lg:top-8 lg:min-h-[calc(100dvh-94px)]">
          <div className="flex flex-col gap-5 sm:gap-8">
            <Brand inverse />
            <div className="pt-8 sm:pt-16">
              <p className="mb-5 flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[#e8c18a] uppercase"><span className="size-2 rounded-full bg-[#d5a35e]" />Winter Blanket Run</p>
              <h1 className="max-w-lg text-4xl leading-[1.05] font-semibold tracking-[-0.04em] sm:text-6xl">Coordinate supplies.<br /><span className="text-[#e8c18a]">Deliver care.</span></h1>
              <p className="mt-6 max-w-sm text-sm leading-relaxed text-white/75 sm:text-base">Manage donations, match supplies to shelter needs, and track every delivery in one workspace.</p>
            </div>
          </div>
          <div className="hidden max-w-md flex-col lg:flex" aria-label="Distribution workflow">
            <p className="mb-4 border-b border-white/20 pb-3 text-xs font-semibold tracking-[0.12em] text-white/60 uppercase">How supplies move</p>
            {[{ icon: Package, label: 'Collection points', text: 'Receive donated supplies' }, { icon: Truck, label: 'Volunteer deliveries', text: 'Pick up allocated bundles' }, { icon: House, label: 'Shelters', text: 'Confirm received supplies' }].map(({ icon: Icon, label, text }, index) => <div key={label}>
              {index > 0 && <ArrowDown className="ml-4 size-4 text-[#d5a35e]/75" aria-hidden="true" />}
              <div className="flex items-center gap-4 py-2"><span className="grid size-10 place-items-center rounded-full border border-white/20 text-[#e8c18a]"><Icon className="size-5" aria-hidden="true" /></span><div><p className="text-sm font-semibold">{label}</p><p className="mt-0.5 text-xs text-white/65">{text}</p></div></div>
            </div>)}
          </div>
        </section>
        <section className="mx-auto flex w-full max-w-xl flex-col justify-center gap-6 pb-6 lg:py-10">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Choose your workspace</h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">Select a demo persona to continue to their workspace.</p>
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
