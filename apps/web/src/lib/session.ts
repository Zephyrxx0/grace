import type { PublicPersona, Role } from '@grace/contracts';

export type Session = { token: string; persona: PublicPersona };

const KEY = 'grace.session';

export function getSession(): Session | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

const CHANGE_EVENT = 'grace:session';
const notify = () => window.dispatchEvent(new Event(CHANGE_EVENT));

export function setSession(session: Session): void {
  window.sessionStorage.setItem(KEY, JSON.stringify(session));
  notify();
}

export function clearSession(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(KEY);
  notify();
}

/** useSyncExternalStore plumbing: the raw string is a stable snapshot between changes. */
export const subscribeToSession = (callback: () => void): (() => void) => {
  window.addEventListener(CHANGE_EVENT, callback);
  return () => window.removeEventListener(CHANGE_EVENT, callback);
};

export const getRawSession = (): string | null => window.sessionStorage.getItem(KEY);

export function parseSession(raw: string | null): Session | null {
  try {
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function homeFor(role: Role): string {
  return role === 'COORDINATOR' ? '/board' : role === 'SHELTER' ? '/shelter' : '/tasks';
}
