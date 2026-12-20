import { beforeEach, describe, expect, it } from 'vitest';
import { assertConservation, repo, revision, stockOf, needOf, useFreshCampaign } from './helpers';
import { bodyOf, call } from './http-helpers';
import { act, approveBlankets, dataOf, expectError, postTask, signInAll, versionOf, type TaskIds, type Tokens,
} from './task-http-helpers';

useFreshCampaign();

let t: Tokens;
let ids: TaskIds;
beforeEach(async () => {
  t = await signInAll();
  ids = await approveBlankets(t.coordinator);
});

describe('POST /v1/tasks/:taskId/claim', () => {
  it('T06 concurrent claims: exactly one wins', async () => {
    const rev = await revision();
    const body = { expectedVersion: 1 };
    const [a, b] = await Promise.all([postTask(t.vol1, ids[0], 'claim', body), postTask(t.vol2, ids[0], 'claim', body)]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    const winner = a.statusCode === 200 ? a : b;
    const loser = a.statusCode === 200 ? b : a;
    const err = expectError(loser, 409, 'TASK_ALREADY_CLAIMED');
    expect(err.details.state).toBe('CLAIMED');
    expect(dataOf(winner).task).toMatchObject({ state: 'CLAIMED', version: 2 });
    expect((await stockOf('point-north', 'blanket')).reserved).toBe(80);
    expect(await revision()).toBe(rev);
    expect(bodyOf(winner).data.revision).toBe(rev);
    await assertConservation();
  });

  it('rejects a second claim by the winner', async () => {
    dataOf(await act(t.vol1, ids[0], 'claim'));
    expectError(await act(t.vol1, ids[0], 'claim'), 409, 'TASK_ALREADY_CLAIMED');
  });

  it('refuses coordinator and shelter', async () => {
    for (const token of [t.coordinator, t.shelterA]) {
      expectError(await postTask(token, ids[0], 'claim', { expectedVersion: 1 }), 403, 'FORBIDDEN');
    }
  });

  it('rejects a stale expectedVersion on an OPEN task', async () => {
    const rev = await revision();
    expectError(await postTask(t.vol1, ids[0], 'claim', { expectedVersion: 9 }), 409, 'VERSION_CONFLICT');
    expect(await revision()).toBe(rev);
  });
});

describe('POST /v1/tasks/:taskId/pickup', () => {
  beforeEach(async () => {
    dataOf(await act(t.vol1, ids[0], 'claim'));
  });

  it('T07 moves reserved stock into transit', async () => {
    const rev = await revision();
    const data = dataOf(await act(t.vol1, ids[0], 'pickup'));
    expect(data.task).toMatchObject({ state: 'PICKED_UP', version: 3 });
    expect(data.stock).toMatchObject({ pointId: 'point-north', sku: 'blanket', reserved: 40, inTransit: 40 });
    expect(await revision()).toBe(rev + 1);
    expect(data.revision).toBe(rev + 1);
    expect((await stockOf('point-north', 'blanket')).reserved).toBe(40);
    expect((await needOf('shelter-a', 'blanket')).committed).toBe(40);
    await assertConservation();
  });

  it('T07 records a PICKUP movement on the board', async () => {
    dataOf(await act(t.vol1, ids[0], 'pickup'));
    const board = bodyOf(await call('GET', '/v1/board', { token: t.coordinator })).data;
    expect(board.activity.some((m: any) => m.type === 'PICKUP' && m.taskId === ids[0])).toBe(true);
  });

  it('refuses other volunteer and coordinator', async () => {
    for (const token of [t.vol2, t.coordinator]) {
      expectError(await act(token, ids[0], 'pickup'), 403, 'FORBIDDEN');
    }
  });

  it('rejects a double pickup', async () => {
    dataOf(await act(t.vol1, ids[0], 'pickup'));
    expectError(await act(t.vol1, ids[0], 'pickup'), 409, 'INVALID_TRANSITION');
  });

  it('rejects a stale expectedVersion with no writes', async () => {
    const rev = await revision();
    expectError(await postTask(t.vol1, ids[0], 'pickup', { expectedVersion: 1 }), 409, 'VERSION_CONFLICT');
    expect(await revision()).toBe(rev);
    expect(await versionOf(ids[0])).toBe(2);
    expect((await repo.getTask(ids[0]))!.state).toBe('CLAIMED');
  });
});
