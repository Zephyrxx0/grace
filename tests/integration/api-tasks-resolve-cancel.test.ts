import { beforeEach, describe, expect, it } from 'vitest';
import { assertConservation, needOf, repo, revision, stockOf, useFreshCampaign } from './helpers';
import { bodyOf, call } from './http-helpers';
import {
  act, approveBlankets, claimAndPickupHttp, dataOf, expectError, receive, signInAll, type TaskIds, type Tokens,
} from './task-http-helpers';

useFreshCampaign();

let t: Tokens;
let ids: TaskIds;
beforeEach(async () => {
  t = await signInAll();
  ids = await approveBlankets(t.coordinator);
});

const partial = async (taskId: string) => {
  await claimAndPickupHttp(t.vol1, taskId);
  dataOf(await receive(t.coordinator, taskId, 35, false));
};
const resolve = (taskId: string, outcome: string, token = t.coordinator) => act(token, taskId, 'resolve', { outcome });
const cancel = (taskId: string, token = t.coordinator) => act(token, taskId, 'cancel', { reason: 'x' });

describe('POST /v1/tasks/:taskId/resolve', () => {
  const outcomes: [string, 0 | 1 | 2, { available: number; lost: number; delivered: number }, number][] = [
    ['RETURNED', 0, { available: 5, lost: 0, delivered: 35 }, 35],
    ['LOST', 1, { available: 0, lost: 5, delivered: 35 }, 35],
    ['DELIVERED', 2, { available: 0, lost: 0, delivered: 40 }, 40],
  ];
  it.each(outcomes)('T13 %s', async (outcome, i, stock, needDelivered) => {
    const taskId = ids[i];
    await partial(taskId);
    const before = await stockOf(i === 1 ? 'point-south' : 'point-north', 'blanket');
    const rev = await revision();
    const data = dataOf(await resolve(taskId, outcome));
    expect(data.task).toMatchObject({ state: 'PARTIALLY_RECEIVED', unresolvedQty: 0 });
    expect(data.task.resolvedAt).toBeTruthy();
    expect(data.stock.inTransit).toBe(0);
    expect(data.stock.available - before.available).toBe(stock.available);
    expect(data.stock.lost - before.lost).toBe(stock.lost);
    expect(data.stock.delivered - before.delivered).toBe(stock.delivered - 35);
    expect(data.need.delivered).toBe(needDelivered);
    expect(data.revision).toBe(rev + 1);
    expect(await revision()).toBe(rev + 1);
    await assertConservation();
  });

  it('rejects a second resolve and resolve on non-partial tasks', async () => {
    await partial(ids[0]);
    dataOf(await resolve(ids[0], 'LOST'));
    expectError(await resolve(ids[0], 'LOST'), 409, 'INVALID_TRANSITION');
    expectError(await resolve(ids[1], 'LOST'), 409, 'INVALID_TRANSITION');
  });

  it('refuses volunteer and shelter', async () => {
    await partial(ids[0]);
    for (const token of [t.vol1, t.shelterA]) expectError(await resolve(ids[0], 'LOST', token), 403, 'FORBIDDEN');
    expect((await repo.getTask(ids[0]))!.resolvedAt).toBeFalsy();
  });
});

describe('POST /v1/tasks/:taskId/cancel', () => {
  it('T14 cancels an OPEN task and frees stock for re-planning', async () => {
    const rev = await revision();
    const data = dataOf(await cancel(ids[1]));
    expect(data.task.state).toBe('CANCELLED');
    expect(data.stock).toMatchObject({ pointId: 'point-south', reserved: 0, available: 40 });
    expect(data.need.committed).toBe(0);
    expect(data.revision).toBe(rev + 1);
    expect((await needOf('shelter-b', 'blanket')).committed).toBe(0);
    await assertConservation();
    const plan = bodyOf(await call('POST', '/v1/plans', { token: t.coordinator, body: { sku: 'blanket' } })).data;
    const maple = plan.bundles.filter((b: any) => b.shelterId === 'shelter-b');
    expect(maple.length).toBeGreaterThan(0);
  });

  it('T14 cancels a CLAIMED task', async () => {
    dataOf(await act(t.vol1, ids[0], 'claim'));
    const data = dataOf(await cancel(ids[0]));
    expect(data.task.state).toBe('CANCELLED');
    expect((await stockOf('point-north', 'blanket')).reserved).toBe(40);
    await assertConservation();
  });

  type State = 'PICKED_UP' | 'PARTIALLY_RECEIVED' | 'DELIVERED' | 'CANCELLED';
  const STATES: State[] = ['PICKED_UP', 'PARTIALLY_RECEIVED', 'DELIVERED', 'CANCELLED'];
  const toState: Record<State, (id: string) => Promise<void>> = {
    PICKED_UP: (id) => claimAndPickupHttp(t.vol1, id),
    PARTIALLY_RECEIVED: partial,
    DELIVERED: async (id) => {
      await claimAndPickupHttp(t.vol1, id);
      dataOf(await receive(t.coordinator, id, 40, true));
    },
    CANCELLED: async (id) => void dataOf(await cancel(id)),
  };

  it.each(STATES)('T15 refuses cancel of a %s task with no writes', async (state) => {
    await toState[state](ids[0]);
    const rev = await revision();
    expectError(await cancel(ids[0]), 409, 'INVALID_TRANSITION');
    expect(await revision()).toBe(rev);
    expect((await repo.getTask(ids[0]))!.state).toBe(state);
  });

  it('refuses volunteer and shelter, and a missing reason', async () => {
    for (const token of [t.vol1, t.shelterA]) expectError(await cancel(ids[0], token), 403, 'FORBIDDEN');
    expectError(await act(t.coordinator, ids[0], 'cancel'), 400, 'INVALID_INPUT');
    expect((await repo.getTask(ids[0]))!.state).toBe('OPEN');
  });

  it('rejects a stale expectedVersion', async () => {
    const res = await call('POST', `/v1/tasks/${ids[0]}/cancel`, { token: t.coordinator, body: { expectedVersion: 7, reason: 'x' } });
    expectError(res, 409, 'VERSION_CONFLICT');
  });
});
