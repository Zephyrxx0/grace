export type Coverage =
  | { kind: 'none' }
  | { kind: 'ok'; covered: number; requested: number; percent: number; over: boolean };

const safe = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

/** Coverage of a shelter need: (delivered + committed) / requested. The percent is capped at 100; `covered` stays truthful. */
export function needCoverage(n: { requested: number; delivered: number; committed: number }): Coverage {
  const requested = safe(n.requested);
  if (requested === 0) return { kind: 'none' };
  const covered = safe(n.delivered) + safe(n.committed);
  return { kind: 'ok', covered, requested, percent: Math.min(100, Math.floor((100 * covered) / requested)), over: covered > requested };
}
