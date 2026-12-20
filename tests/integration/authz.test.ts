import { describe, expect, it } from 'vitest';
import {
  actorOf, approvePlanFor, claimAndPickup, coordinator, expectCode, needOf, pickedUpFirstTask, repo, revision,
  shelterB, useFreshCampaign, uuid, vol1,
} from './helpers';

useFreshCampaign();

describe('T19 role and ownership matrix', () => {
  it('rejects wrong roles for every command and writes nothing', async () => {
    const { tasks, plan } = await approvePlanFor('blanket');
    const taskId = (tasks[0] as { taskId: string }).taskId;
    const need = await needOf('shelter-a', 'blanket');
    const rev = await revision();
    const shelter = actorOf('shelter-a-op');

    const denied: [string, Promise<unknown>][] = [
      ['receiveStock/volunteer', repo.receiveStock(vol1, { pointId: 'point-north', sku: 'blanket', quantity: 1, requestId: uuid() })],
      ['receiveStock/shelter', repo.receiveStock(shelter, { pointId: 'point-north', sku: 'blanket', quantity: 1, requestId: uuid() })],
      ['createNeed/volunteer', repo.createNeed(vol1, { shelterId: 'shelter-c', sku: 'jacket', requested: 1 })],
      ['patchNeed/volunteer', repo.patchNeed(vol1, need.needId, { requested: 5, expectedVersion: need.version })],
      ['createPlan/shelter', repo.createPlan(shelter, {})],
      ['approvePlan/volunteer', repo.approvePlan(vol1, plan.planId, { expectedRevision: rev })],
      ['claimTask/shelter', repo.claimTask(shelter, taskId, { expectedVersion: 1 })],
      ['pickupTask/shelter', repo.pickupTask(shelter, taskId, { expectedVersion: 1 })],
      ['receiveTask/volunteer', repo.receiveTask(vol1, taskId, { receivedQuantity: 1, remainingExpected: true, expectedVersion: 1, requestId: uuid() })],
      ['cancelTask/shelter', repo.cancelTask(shelter, taskId, { expectedVersion: 1, reason: 'x' })],
      ['cancelTask/volunteer', repo.cancelTask(vol1, taskId, { expectedVersion: 1, reason: 'x' })],
      ['resolveTask/shelter', repo.resolveTask(shelter, taskId, { outcome: 'LOST', expectedVersion: 1 })],
    ];
    for (const [label, call] of denied) {
      await expectCode(call, 'FORBIDDEN').catch((e) => {
        throw new Error(`${label}: ${e.message}`);
      });
    }
    expect(await revision()).toBe(rev);
  });

  it('blocks shelter operators from other shelters', async () => {
    const id = await pickedUpFirstTask();
    const task = (await repo.getTask(id))!;
    const need = await needOf('shelter-a', 'blanket');
    await expectCode(
      repo.receiveTask(shelterB, id, { receivedQuantity: 1, remainingExpected: true, expectedVersion: task.version, requestId: uuid() }),
      'FORBIDDEN',
    );
    await expectCode(repo.patchNeed(shelterB, need.needId, { requested: 5, expectedVersion: need.version }), 'FORBIDDEN');
    await expectCode(repo.createNeed(shelterB, { shelterId: 'shelter-a', sku: 'jacket', requested: 1 }), 'FORBIDDEN');
    expect((await repo.getTask(id))?.receivedQty).toBe(0);
  });

  it('keeps coordinator-only claim rule even for assisted flows', async () => {
    const { tasks } = await approvePlanFor('blanket');
    const id = (tasks[0] as { taskId: string }).taskId;
    await expectCode(repo.claimTask(coordinator, id, { expectedVersion: 1 }), 'FORBIDDEN');
    expect((await claimAndPickup(id)).task.state).toBe('PICKED_UP');
  });
});
