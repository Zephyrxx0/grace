import { BUNDLE_CAPACITY, DISTANCES, NEEDS, POINTS, SHELTERS, STOCK } from '@grace/contracts';
import type { AllocationInput } from '../src';

export function fixtureInput(overrides: Partial<AllocationInput> = {}): AllocationInput {
  return {
    bundleCapacity: BUNDLE_CAPACITY,
    points: POINTS.map((p) => ({ id: p.id, order: p.order })),
    shelters: SHELTERS.map((s) => ({ id: s.id, order: s.order })),
    distances: structuredClone(DISTANCES) as AllocationInput['distances'],
    stocks: STOCK.map((s) => ({ pointId: s.pointId, sku: s.sku, available: s.available })),
    needs: NEEDS.map((n) => ({
      shelterId: n.shelterId, sku: n.sku, requested: n.requested,
      delivered: n.delivered, committed: n.committed, urgent: n.urgent,
    })),
    ...overrides,
  };
}

export const stock = (pointId: string, sku: string, available: number) => ({ pointId, sku, available });
export const need = (
  shelterId: string, sku: string, requested: number,
  extra: Partial<AllocationInput['needs'][number]> = {},
): AllocationInput['needs'][number] => ({ shelterId, sku, requested, delivered: 0, committed: 0, urgent: false, ...extra });

/** Deterministic Fisher-Yates using a tiny LCG (no Math.random). */
export function shuffled<T>(xs: readonly T[], seed: number): T[] {
  const out = [...xs];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
