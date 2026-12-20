import { describe, expect, it } from 'vitest';
import {
  approvePlanFor, assertConservation, claimAndPickup, coordinator, expectCode, needOf, pickedUpFirstTask, receiveOf,
  repo, revision, stockOf, useFreshCampaign, vol1,
} from './helpers';

useFreshCampaign();

describe('resolve', () => {
  const cases = [
    { outcome: 'RETURNED', available: 5, lost: 0, delivered: 35, needDelivered: 35 },
    { outcome: 'LOST', available: 0, lost: 5, delivered: 35, needDelivered: 35 },
    { outcome: 'DELIVERED', available: 0, lost: 0, delivered: 40, needDelivered: 40 },
  ] as const;

  for (const c of cases) {
    it(`T13 resolves 5 units as ${c.outcome}`, async () => {
      const id = await pickedUpFirstTask();
      await receiveOf(id, 35, false);
      const rev = await revision();
      const task = (await repo.getTask(id))!;
      const res = await repo.resolveTask(coordinator, id, { outcome: c.outcome, expectedVersion: task.version });
      expect(res.task.unresolvedQty).toBe(0);
      expect(res.task.resolvedAt).toBeDefined();
      const north = await stockOf('point-north', 'blanket');
      expect([north.available, north.lost, north.delivered, north.inTransit]).toEqual([c.available, c.lost, c.delivered, 0]);
      expect((await needOf('shelter-a', 'blanket')).delivered).toBe(c.needDelivered);
      expect(await revision()).toBe(rev + 1);
      await assertConservation();
    });
  }

  it('rejects resolving a task with nothing unresolved', async () => {
    const id = await pickedUpFirstTask();
    const task = (await repo.getTask(id))!;
    await expectCode(repo.resolveTask(coordinator, id, { outcome: 'LOST', expectedVersion: task.version }), 'INVALID_TRANSITION');
  });
});

describe('cancel', () => {
  it('T14 cancels OPEN and CLAIMED tasks and frees stock for the next plan', async () => {
    const { tasks } = await approvePlanFor('blanket');
    const [open, claimed] = tasks as { taskId: string }[];
    await repo.claimTask(vol1, claimed!.taskId, { expectedVersion: 1 });
    const claimedTask = (await repo.getTask(claimed!.taskId))!;
    const rev = await revision();
    await repo.cancelTask(coordinator, open!.taskId, { expectedVersion: 1, reason: 'Duplicate demand' });
    await repo.cancelTask(coordinator, claimed!.taskId, { expectedVersion: claimedTask.version, reason: 'Road closed' });
    expect(await revision()).toBe(rev + 2);
    expect((await stockOf('point-north', 'blanket')).available).toBe(40);
    expect((await stockOf('point-south', 'blanket')).available).toBe(40);
    expect((await needOf('shelter-a', 'blanket')).committed).toBe(0);
    const next = await repo.createPlan(coordinator, { sku: 'blanket' });
    expect(next.metricsBySku[0]?.available).toBe(80);
    await assertConservation();
  });

  it('T15 cannot cancel picked-up, partial, delivered or cancelled tasks', async () => {
    const { tasks } = await approvePlanFor('blanket');
    const ids = (tasks as { taskId: string }[]).map((t) => t.taskId);
    await claimAndPickup(ids[0]!);
    await claimAndPickup(ids[1]!);
    await receiveOf(ids[1]!, 10, false);
    await claimAndPickup(ids[2]!);
    await receiveOf(ids[2]!, 40, false);
    const rev = await revision();
    for (const id of ids) {
      const t = (await repo.getTask(id))!;
      await expectCode(repo.cancelTask(coordinator, id, { expectedVersion: t.version, reason: 'x' }), 'INVALID_TRANSITION');
    }
    expect(await revision()).toBe(rev);
  });

  it('cannot cancel an already cancelled task', async () => {
    const { tasks } = await approvePlanFor('blanket');
    const id = (tasks[0] as { taskId: string }).taskId;
    await repo.cancelTask(coordinator, id, { expectedVersion: 1, reason: 'x' });
    const t = (await repo.getTask(id))!;
    await expectCode(repo.cancelTask(coordinator, id, { expectedVersion: t.version, reason: 'y' }), 'INVALID_TRANSITION');
  });
});

describe('need edits during a run', () => {
  it('T16 lowering a need below delivered + committed flags over-commitment without touching stock', async () => {
    const { tasks } = await approvePlanFor('blanket');
    const draft = await repo.createPlan(coordinator, { sku: 'blanket' });
    const need = await needOf('shelter-a', 'blanket');
    const res = await repo.patchNeed(coordinator, need.needId, { requested: 30, expectedVersion: need.version });
    expect(res).toMatchObject({ overCommitted: true, actionable: 0 });
    expect((await repo.loadCampaign()).tasks).toHaveLength(tasks.length);
    expect((await stockOf('point-north', 'blanket')).reserved).toBe(80);
    expect(draft.inputRevision).toBeLessThan(res.revision);
  });

  it('T17 a need change after pickup leaves the picked-up task alone and excludes in-transit stock', async () => {
    const id = await pickedUpFirstTask();
    const need = await needOf('shelter-b', 'blanket');
    const res = await repo.patchNeed(coordinator, need.needId, { urgent: true, expectedVersion: need.version });
    expect(res.revision).toBe(4);
    expect((await repo.getTask(id))?.state).toBe('PICKED_UP');
    const next = await repo.createPlan(coordinator, { sku: 'blanket' });
    expect(next.metricsBySku[0]?.available).toBe(0);
    expect((await stockOf('point-north', 'blanket')).inTransit).toBe(40);
  });
});
