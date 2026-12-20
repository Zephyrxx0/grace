import { describe, expect, it } from 'vitest';
import {
  approvePlanFor, assertConservation, coordinator, expectCode, needOf, repo, revision, stockOf, useFreshCampaign, uuid,
} from './helpers';

useFreshCampaign();

describe('createPlan / approvePlan', () => {
  it('T02 approves the fixture blanket plan atomically', async () => {
    const { tasks, revision: rev, summary } = await approvePlanFor('blanket');
    expect(tasks.map((t) => [t.pointId, t.shelterId, t.quantity, t.state])).toEqual([
      ['point-north', 'shelter-a', 40, 'OPEN'],
      ['point-south', 'shelter-b', 40, 'OPEN'],
      ['point-north', 'shelter-c', 40, 'OPEN'],
    ]);
    expect(summary).toEqual({ tasksCreated: 3, stockUpdates: 2, needUpdates: 3 });
    expect(rev).toBe(2);
    expect(await revision()).toBe(2);
    const north = await stockOf('point-north', 'blanket');
    const south = await stockOf('point-south', 'blanket');
    expect([north.available, north.reserved, north.inTransit]).toEqual([0, 80, 0]);
    expect([south.available, south.reserved, south.inTransit]).toEqual([0, 40, 0]);
    for (const s of ['shelter-a', 'shelter-b', 'shelter-c']) expect((await needOf(s, 'blanket')).committed).toBe(40);
    const c = await repo.loadCampaign();
    expect(c.movements.filter((m) => m.type === 'PLAN_APPROVED')).toHaveLength(3);
    await assertConservation();
  });

  it('writes a DRAFT plan without bumping the revision or touching stock', async () => {
    const plan = await repo.createPlan(coordinator, {});
    expect(plan).toMatchObject({ status: 'DRAFT', effectiveStatus: 'DRAFT', inputRevision: 1 });
    expect(plan.bundles).toHaveLength(6);
    expect(await revision()).toBe(1);
    expect((await stockOf('point-north', 'blanket')).available).toBe(80);
  });

  it('rejects an unknown sku', async () => {
    await expectCode(repo.createPlan(coordinator, { sku: 'sock' }), 'INVALID_INPUT');
  });

  it('T03 two concurrent approvals: exactly one succeeds, no double deltas', async () => {
    const plan = await repo.createPlan(coordinator, { sku: 'blanket' });
    const input = { expectedRevision: plan.inputRevision };
    const results = await Promise.allSettled([
      repo.approvePlan(coordinator, plan.planId, input),
      repo.approvePlan(coordinator, plan.planId, input),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failure = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(['INVALID_TRANSITION', 'STALE_PLAN']).toContain(failure.reason.code);
    const c = await repo.loadCampaign();
    expect(c.tasks).toHaveLength(3);
    expect((await stockOf('point-north', 'blanket')).reserved).toBe(80);
    await assertConservation();
  });

  it('T04 approval after a need edit is STALE_PLAN and writes nothing', async () => {
    const plan = await repo.createPlan(coordinator, { sku: 'blanket' });
    const need = await needOf('shelter-a', 'blanket');
    await repo.patchNeed(coordinator, need.needId, { requested: 90, expectedVersion: need.version });
    const err = await expectCode(repo.approvePlan(coordinator, plan.planId, { expectedRevision: plan.inputRevision }), 'STALE_PLAN');
    expect(err.details).toEqual({ currentRevision: 2 });
    expect((await repo.loadCampaign()).tasks).toHaveLength(0);
    expect((await stockOf('point-north', 'blanket')).available).toBe(80);
  });

  it('T05 approval after a stock receipt is STALE_PLAN; the receipt remains', async () => {
    const plan = await repo.createPlan(coordinator, { sku: 'blanket' });
    await repo.receiveStock(coordinator, { pointId: 'point-north', sku: 'blanket', quantity: 10, requestId: uuid() });
    await expectCode(repo.approvePlan(coordinator, plan.planId, { expectedRevision: plan.inputRevision }), 'STALE_PLAN');
    expect((await stockOf('point-north', 'blanket')).available).toBe(90);
  });

  it('rejects unknown and already approved plans', async () => {
    await expectCode(repo.approvePlan(coordinator, 'plan-nope', { expectedRevision: 1 }), 'NOT_FOUND');
    const { plan } = await approvePlanFor('blanket');
    await expectCode(repo.approvePlan(coordinator, plan.planId, { expectedRevision: 2 }), 'INVALID_TRANSITION');
  });

  it('returns EMPTY_PLAN for a plan with no stock to allocate', async () => {
    await approvePlanFor('blanket');
    const plan = await repo.createPlan(coordinator, { sku: 'blanket' });
    expect(plan.bundles).toHaveLength(0);
    await expectCode(repo.approvePlan(coordinator, plan.planId, { expectedRevision: plan.inputRevision }), 'EMPTY_PLAN');
  });

  it('returns PLAN_TOO_LARGE when a proposal needs more than 20 bundles', async () => {
    await repo.receiveStock(coordinator, { pointId: 'point-north', sku: 'blanket', quantity: 2000, requestId: uuid() });
    for (const s of ['shelter-a', 'shelter-b', 'shelter-c']) {
      const n = await needOf(s, 'blanket');
      await repo.patchNeed(coordinator, n.needId, { requested: 600, expectedVersion: n.version });
    }
    await expectCode(repo.createPlan(coordinator, { sku: 'blanket' }), 'PLAN_TOO_LARGE');
  });
});
