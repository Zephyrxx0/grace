import { describe, expect, it } from 'vitest';
import {
  approvePlanFor, assertConservation, claimAndPickup, coordinator, expectCode, needOf, pickedUpFirstTask, receiveOf,
  repo, revision, shelterA, stockOf, useFreshCampaign, uuid, vol1, vol2,
} from './helpers';

useFreshCampaign();

async function firstTaskId() {
  const { tasks } = await approvePlanFor('blanket');
  return (tasks[0] as { taskId: string }).taskId;
}

describe('claim and pickup', () => {
  it('T06 concurrent claims: one wins, the other is TASK_ALREADY_CLAIMED', async () => {
    const id = await firstTaskId();
    const results = await Promise.allSettled([
      repo.claimTask(vol1, id, { expectedVersion: 1 }),
      repo.claimTask(vol2, id, { expectedVersion: 1 }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const lost = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(lost.reason.code).toBe('TASK_ALREADY_CLAIMED');
    expect((await stockOf('point-north', 'blanket')).reserved).toBe(80);
    expect((await repo.getTask(id))?.claimedBy).toMatch(/^vol-/);
  });

  it('T07 pickup moves reserved to in-transit and leaves the need alone', async () => {
    const id = await firstTaskId();
    const before = await revision();
    const claimed = await repo.claimTask(vol1, id, { expectedVersion: 1 });
    expect(await revision()).toBe(before);
    const res = await repo.pickupTask(vol1, id, { expectedVersion: claimed.task.version });
    expect(res.task.state).toBe('PICKED_UP');
    const north = await stockOf('point-north', 'blanket');
    expect([north.reserved, north.inTransit]).toEqual([40, 40]);
    expect((await needOf('shelter-a', 'blanket')).committed).toBe(40);
    expect(await revision()).toBe(before + 1);
    const c = await repo.loadCampaign();
    expect(c.movements.some((m) => m.type === 'PICKUP')).toBe(true);
  });

  it('T08 wrong actors are FORBIDDEN and nothing changes', async () => {
    const id = await firstTaskId();
    await expectCode(repo.claimTask(coordinator, id, { expectedVersion: 1 }), 'FORBIDDEN');
    const claimed = await repo.claimTask(vol1, id, { expectedVersion: 1 });
    const rev = await revision();
    await expectCode(repo.pickupTask(vol2, id, { expectedVersion: claimed.task.version }), 'FORBIDDEN');
    await expectCode(repo.pickupTask(coordinator, id, { expectedVersion: claimed.task.version }), 'FORBIDDEN');
    expect((await repo.getTask(id))?.state).toBe('CLAIMED');
    expect(await revision()).toBe(rev);
  });

  it('reports stale versions and missing tasks', async () => {
    const id = await firstTaskId();
    await expectCode(repo.claimTask(vol1, id, { expectedVersion: 7 }), 'VERSION_CONFLICT');
    await expectCode(repo.claimTask(vol1, 'task-nope', { expectedVersion: 1 }), 'NOT_FOUND');
    await repo.claimTask(vol1, id, { expectedVersion: 1 });
    await expectCode(repo.pickupTask(vol1, id, { expectedVersion: 1 }), 'VERSION_CONFLICT');
  });
});

describe('receipts', () => {
  it('T09 partial receipt with remainder not expected reopens the need', async () => {
    const id = await pickedUpFirstTask();
    const rev = await revision();
    const res = await receiveOf(id, 35, false);
    expect(res.task).toMatchObject({ state: 'PARTIALLY_RECEIVED', receivedQty: 35, unresolvedQty: 5, remainingExpected: false });
    const north = await stockOf('point-north', 'blanket');
    expect([north.inTransit, north.delivered]).toEqual([5, 35]);
    const need = await needOf('shelter-a', 'blanket');
    expect([need.delivered, need.committed]).toEqual([35, 0]);
    expect(await revision()).toBe(rev + 1);
    await assertConservation();
  });

  it('T10 partial receipt with remainder still expected keeps it committed', async () => {
    const id = await pickedUpFirstTask();
    const res = await receiveOf(id, 35, true);
    expect(res.task).toMatchObject({ state: 'PARTIALLY_RECEIVED', remainingExpected: true });
    expect((await needOf('shelter-a', 'blanket')).committed).toBe(5);
    const second = await receiveOf(id, 5, true);
    expect(second.task.state).toBe('DELIVERED');
  });

  it('T11 replaying a receipt requestId is DUPLICATE_REQUEST', async () => {
    const id = await pickedUpFirstTask();
    const task = (await repo.getTask(id))!;
    const input = { receivedQuantity: 10, remainingExpected: true, expectedVersion: task.version, requestId: uuid() };
    await repo.receiveTask(coordinator, id, input);
    await expectCode(repo.receiveTask(coordinator, id, input), 'DUPLICATE_REQUEST');
    expect((await stockOf('point-north', 'blanket')).delivered).toBe(10);
  });

  it('T12 receiving everything delivers the task', async () => {
    const id = await pickedUpFirstTask();
    const res = await receiveOf(id, 40, false, shelterA);
    expect(res.task).toMatchObject({ state: 'DELIVERED', remainingExpected: null, unresolvedQty: 0 });
    const need = await needOf('shelter-a', 'blanket');
    expect([need.delivered, need.committed]).toEqual([40, 0]);
    expect((await stockOf('point-north', 'blanket')).inTransit).toBe(0);
  });

  it('allows a zero-unit receipt that only writes task, ledger and revision', async () => {
    const id = await pickedUpFirstTask();
    const res = await receiveOf(id, 0, true);
    expect(res.task).toMatchObject({ state: 'PARTIALLY_RECEIVED', unresolvedQty: 40, receivedQty: 0 });
    expect((await stockOf('point-north', 'blanket')).inTransit).toBe(40);
  });

  it('rejects out-of-range quantities and receipts on settled tasks', async () => {
    const id = await pickedUpFirstTask();
    await expectCode(receiveOf(id, 41, true), 'INVALID_INPUT');
    await receiveOf(id, 35, false);
    await expectCode(receiveOf(id, 1, true), 'INVALID_TRANSITION');
  });
});

describe('claimAndPickup helper sanity', () => {
  it('second volunteer can pick up their own claim', async () => {
    const { tasks } = await approvePlanFor('blanket');
    const res = await claimAndPickup((tasks[1] as { taskId: string }).taskId, vol2);
    expect(res.task.claimedBy).toBe('vol-2');
  });
});
