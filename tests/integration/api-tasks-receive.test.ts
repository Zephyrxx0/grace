import { beforeEach, describe, expect, it } from 'vitest';
import { assertConservation, needOf, repo, revision, stockOf, useFreshCampaign, uuid } from './helpers';
import {
  approveBlankets, claimAndPickupHttp, dataOf, expectError, postTask, receive, signInAll, versionOf, type TaskIds, type Tokens,
} from './task-http-helpers';

useFreshCampaign();

let t: Tokens;
let ids: TaskIds;
beforeEach(async () => {
  t = await signInAll();
  ids = await approveBlankets(t.coordinator);
  await claimAndPickupHttp(t.vol1, ids[0]);
});

describe('POST /v1/tasks/:taskId/receive', () => {
  it('T09 refuses another shelter without leaking task fields', async () => {
    const res = await receive(t.shelterB, ids[0], 35, false);
    const err = expectError(res, 403, 'FORBIDDEN');
    expect(JSON.stringify(err.details ?? {})).not.toMatch(/state|quantity|version|taskId/i);
  });

  it('T09 partial receive by the owning shelter', async () => {
    const rev = await revision();
    const data = dataOf(await receive(t.shelterA, ids[0], 35, false));
    expect(data.task).toMatchObject({ state: 'PARTIALLY_RECEIVED', receivedQty: 35, unresolvedQty: 5, remainingExpected: false });
    expect(data.stock).toMatchObject({ pointId: 'point-north', inTransit: 5, delivered: 35 });
    expect(data.need).toMatchObject({ delivered: 35, committed: 0, actionable: 65 });
    expect(data.revision).toBe(rev + 1);
    expect(await revision()).toBe(rev + 1);
    await assertConservation();
  });

  it('T11 resent requestId is a duplicate with no change', async () => {
    const body = { receivedQuantity: 10, remainingExpected: true, expectedVersion: await versionOf(ids[0]), requestId: uuid() };
    dataOf(await postTask(t.shelterA, ids[0], 'receive', body));
    const rev = await revision();
    expectError(await postTask(t.shelterA, ids[0], 'receive', body), 409, 'DUPLICATE_REQUEST');
    expect(await revision()).toBe(rev);
    expect((await stockOf('point-north', 'blanket')).delivered).toBe(10);
  });

  it('rejects a second receive once remainingExpected was false', async () => {
    dataOf(await receive(t.shelterA, ids[0], 35, false));
    expectError(await receive(t.shelterA, ids[0], 5, false), 409, 'INVALID_TRANSITION');
  });

  it('T10 two-step receive ends DELIVERED', async () => {
    const first = dataOf(await receive(t.shelterA, ids[0], 35, true));
    expect(first.task).toMatchObject({ state: 'PARTIALLY_RECEIVED', unresolvedQty: 5, remainingExpected: true });
    expect(first.need).toMatchObject({ committed: 5, delivered: 35 });
    expect(first.stock.inTransit).toBe(5);
    const last = dataOf(await receive(t.shelterA, ids[0], 5, true));
    expect(last.task).toMatchObject({ state: 'DELIVERED', unresolvedQty: 0, receivedQty: 40 });
    expect(last.need).toMatchObject({ committed: 0, delivered: 40 });
    expect(last.stock).toMatchObject({ inTransit: 0, delivered: 40 });
    await assertConservation();
  });

  it('T12 full receive by coordinator is DELIVERED; later receive is illegal', async () => {
    const data = dataOf(await receive(t.coordinator, ids[0], 40, true));
    expect(data.task.state).toBe('DELIVERED');
    expect(data.stock.inTransit).toBe(0);
    expectError(await receive(t.shelterA, ids[0], 1, true), 409, 'INVALID_TRANSITION');
    await assertConservation();
  });

  it('rejects out-of-range quantities with no writes', async () => {
    const rev = await revision();
    for (const q of [41, -1, 1.5]) expectError(await receive(t.shelterA, ids[0], q, true), 400, 'INVALID_INPUT');
    expect(await revision()).toBe(rev);
    expect((await repo.getTask(ids[0]))!.state).toBe('PICKED_UP');
  });

  it('rejects a stale expectedVersion', async () => {
    const body = { receivedQuantity: 5, remainingExpected: true, expectedVersion: 1, requestId: uuid() };
    expectError(await postTask(t.shelterA, ids[0], 'receive', body), 409, 'VERSION_CONFLICT');
  });

  it('refuses volunteers', async () => {
    expectError(await receive(t.vol1, ids[0], 5, true), 403, 'FORBIDDEN');
    expect((await needOf('shelter-a', 'blanket')).committed).toBe(40);
  });
});
