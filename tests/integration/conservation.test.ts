import { describe, expect, it } from 'vitest';
import { AppError } from '../../apps/api/src/errors';
import type { Campaign } from '../../apps/api/src/repo/types';
import { actorOf, assertConservation, coordinator, repo, useFreshCampaign, uuid } from './helpers';

useFreshCampaign();

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Step = (c: Campaign, pick: <T>(xs: T[]) => T | undefined, int: (lo: number, hi: number) => number) => Promise<number> | null;

/** Each step returns null when it has no legal target, else a promise resolving to units received into stock. */
const steps: Step[] = [
  (_c, pick, int) => {
    const point = pick(['point-north', 'point-south']);
    const sku = pick(['blanket', 'jacket']);
    return point && sku
      ? repo.receiveStock(coordinator, { pointId: point, sku, quantity: int(1, 40), requestId: uuid() }).then(() => 0)
      : null;
  },
  () => repo.createPlan(coordinator, {}).then(() => 0),
  (c) => {
    const draft = [...c.plans].reverse().find((p) => p.status === 'DRAFT');
    return draft ? repo.approvePlan(coordinator, draft.planId, { expectedRevision: c.meta.revision }).then(() => 0) : null;
  },
  (c, pick) => {
    const t = pick(c.tasks.filter((x) => x.state === 'OPEN'));
    return t ? repo.claimTask(actorOf(pick(['vol-1', 'vol-2'])!), t.taskId, { expectedVersion: t.version }).then(() => 0) : null;
  },
  (c, pick) => {
    const t = pick(c.tasks.filter((x) => x.state === 'CLAIMED'));
    return t ? repo.pickupTask(actorOf(t.claimedBy!), t.taskId, { expectedVersion: t.version }).then(() => 0) : null;
  },
  (c, pick, int) => {
    const t = pick(c.tasks.filter((x) => x.state === 'PICKED_UP' || (x.state === 'PARTIALLY_RECEIVED' && x.remainingExpected === true)));
    if (!t) return null;
    const receivedQuantity = int(0, t.quantity - t.receivedQty);
    const remainingExpected = int(0, 1) === 1;
    return repo.receiveTask(coordinator, t.taskId, { receivedQuantity, remainingExpected, expectedVersion: t.version, requestId: uuid() }).then(() => 0);
  },
  (c, pick) => {
    const t = pick(c.tasks.filter((x) => x.state === 'OPEN' || x.state === 'CLAIMED'));
    return t ? repo.cancelTask(coordinator, t.taskId, { expectedVersion: t.version, reason: 'random' }).then(() => 0) : null;
  },
  (c, pick) => {
    const t = pick(c.tasks.filter((x) => x.state === 'PARTIALLY_RECEIVED' && x.remainingExpected === false && x.unresolvedQty > 0));
    const outcome = pick(['RETURNED', 'LOST', 'DELIVERED'] as const);
    return t && outcome ? repo.resolveTask(coordinator, t.taskId, { outcome, expectedVersion: t.version }).then(() => 0) : null;
  },
  (c, pick, int) => {
    const n = pick(c.needs);
    return n ? repo.patchNeed(coordinator, n.needId, { requested: int(0, 120), urgent: int(0, 1) === 1, expectedVersion: n.version }).then(() => 0) : null;
  },
];

describe('T24 conservation under random operations', () => {
  it('keeps stock conserved and receivedTotal fixed unless stock was received', async () => {
    const rand = mulberry32(20240607);
    const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    const pick = <T,>(xs: T[]): T | undefined => xs[Math.floor(rand() * xs.length)];
    let expectedReceived = 150;
    const exercised = new Set<number>();

    for (let i = 0; i < 200; i++) {
      const c = await repo.loadCampaign();
      const order = steps.map((_, idx) => idx).sort(() => rand() - 0.5);
      // Bias towards progressing the lifecycle once tasks exist.
      const preferred = c.tasks.length > 0 && rand() < 0.8 ? order.filter((idx) => idx >= 3) : order;
      for (const idx of preferred) {
        const run = steps[idx]!(c, pick, int);
        if (!run) continue;
        try {
          await run;
          exercised.add(idx);
          if (idx === 0) {
            const after = await repo.loadCampaign();
            expectedReceived = after.stocks.reduce((a, s) => a + s.receivedTotal, 0);
          }
        } catch (e) {
          expect(e).toBeInstanceOf(AppError);
        }
        break;
      }
      await assertConservation();
      const now = await repo.loadCampaign();
      expect(now.stocks.reduce((a, s) => a + s.receivedTotal, 0)).toBe(expectedReceived);
    }
    expect(exercised.size).toBeGreaterThanOrEqual(6);
  });
});
