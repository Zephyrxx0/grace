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

export function setSession(session: Session): void {
  window.sessionStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession(): void {
  if (typeof window !== 'undefined') window.sessionStorage.removeItem(KEY);
}

export function homeFor(role: Role): string {
  return role === 'COORDINATOR' ? '/board' : role === 'SHELTER' ? '/shelter' : '/tasks';
}
