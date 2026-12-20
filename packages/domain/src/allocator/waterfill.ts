import { byShelter } from './compare';
import type { OrderedNeed } from './types';

type Candidate = { need: OrderedNeed; allocated: number };

/**
 * Coverage in whole units (delivered + committed + allocated so far).
 * The spec's fixture results (jackets 15/15, not the 17/13 a pure ratio rule gives)
 * require max-min fairness on absolute units, capped by each need's actionable quantity.
 */
const unitsOf = (c: Candidate) => c.need.delivered + c.need.committed + c.allocated;

function pickLowest(candidates: readonly Candidate[]): Candidate | undefined {
  let best: Candidate | undefined;
  for (const c of candidates) {
    if (c.allocated >= c.need.actionable) continue;
    if (!best) {
      best = c;
      continue;
    }
    const diff = unitsOf(c) - unitsOf(best);
    if (diff < 0 || (diff === 0 && byShelter(c.need, best.need) < 0)) best = c;
  }
  return best;
}

/**
 * Max-min fair share by one-unit water-filling. Returns allocation per shelterId.
 * Caller guarantees every need in the group has actionable > 0.
 */
export function waterFill(group: readonly OrderedNeed[], stock: number): Map<string, number> {
  const candidates: Candidate[] = group.map((need) => ({ need, allocated: 0 }));
  for (let left = stock; left > 0; left--) {
    const next = pickLowest(candidates);
    if (!next) break;
    next.allocated++;
  }
  return new Map(candidates.map((c) => [c.need.shelterId, c.allocated]));
}
