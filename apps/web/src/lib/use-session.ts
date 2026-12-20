'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { Role } from '@grace/contracts';
import { getRawSession, parseSession, subscribeToSession, type Session } from './session';

const RAW_ON_SERVER = undefined;

/** The stored session, `null` when absent, `undefined` before the browser has been read (SSR / first paint). */
export function useStoredSession(): Session | null | undefined {
  const raw = useSyncExternalStore(subscribeToSession, getRawSession, () => RAW_ON_SERVER);
  return useMemo(() => (raw === undefined ? undefined : parseSession(raw)), [raw]);
}

/**
 * Like `useStoredSession`, but sends the user to sign-in when the session is missing or the role does not
 * match. Returns the session only when it is allowed. The server enforces access either way.
 */
export function useRequiredSession(role: Role): Session | null {
  const router = useRouter();
  const session = useStoredSession();
  const allowed = session?.persona.role === role;

  useEffect(() => {
    if (session !== undefined && !allowed) router.replace('/');
  }, [session, allowed, router]);

  return allowed ? session : null;
}
