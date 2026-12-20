import type { Bundle, Transfer } from '@grace/contracts';
import { DomainError } from '../errors';
import { MAX_BUNDLES } from './types';

/** Split each transfer into chunks of `capacity`; indexes are global and 1-based. */
export function splitBundles(transfers: readonly Transfer[], capacity: number): Bundle[] {
  const bundles: Bundle[] = [];
  for (const t of transfers) {
    for (let left = t.quantity; left > 0; left -= capacity) {
      bundles.push({ ...t, quantity: Math.min(capacity, left), index: bundles.length + 1 });
    }
  }
  return bundles;
}

export function assertBundleLimit(bundles: readonly Bundle[]): void {
  if (bundles.length > MAX_BUNDLES) {
    throw new DomainError('PLAN_TOO_LARGE', `Proposal needs ${bundles.length} bundles; the limit is ${MAX_BUNDLES}.`, {
      bundles: bundles.length,
      max: MAX_BUNDLES,
    });
  }
}
