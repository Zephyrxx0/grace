import { beforeEach, describe, expect, it } from 'vitest';
import { repo, revision, useFreshCampaign, uuid } from './helpers';
import { call } from './http-helpers';
import {
  act, approveBlankets, claimAndPickupHttp, dataOf, expectError, postTask, receive, signInAll, type TaskIds, type Tokens,
} from './task-http-helpers';

useFreshCampaign();

let t: Tokens;
let ids: TaskIds;
beforeEach(async () => {
  t = await signInAll();
  ids = await approveBlankets(t.coordinator);
});

const ACTIONS = ['claim', 'pickup', 'receive', 'cancel', 'resolve'] as const;
type Action = (typeof ACTIONS)[number];

const validBodies: Record<Action, () => Record<string, unknown>> = {
  claim: () => ({ expectedVersion: 1 }),
  pickup: () => ({ expectedVersion: 1 }),
  receive: () => ({ expectedVersion: 1, receivedQuantity: 1, remainingExpected: true, requestId: uuid() }),
  cancel: () => ({ expectedVersion: 1, reason: 'x' }),
  resolve: () => ({ expectedVersion: 1, outcome: 'LOST' }),
};
const roleFor = (action: Action) => (action === 'receive' ? 'coordinator' : action === 'cancel' || action === 'resolve' ? 'coordinator' : 'vol1');
const tokenOf = (action: Action) => t[roleFor(action) as keyof Tokens];

describe('task route validation', () => {
  it.each(ACTIONS)('%s on an unknown task is 404', async (action) => {
    const res = await postTask(tokenOf(action), 'task-nope', action, validBodies[action]());
    expect(res.statusCode).toBe(404);
  });

  it.each(ACTIONS)('%s rejects an extra field', async (action) => {
    const res = await postTask(tokenOf(action), ids[0], action, { ...validBodies[action](), extra: 1 });
    expectError(res, 400, 'INVALID_INPUT');
  });

  it.each(ACTIONS)('%s rejects a missing expectedVersion', async (action) => {
    const { expectedVersion: _drop, ...rest } = validBodies[action]();
    expectError(await postTask(tokenOf(action), ids[0], action, rest), 400, 'INVALID_INPUT');
  });

  it('resolve rejects an unknown outcome and a missing outcome', async () => {
    expectError(await postTask(t.coordinator, ids[0], 'resolve', { expectedVersion: 1, outcome: 'BROKEN' }), 400, 'INVALID_INPUT');
    expectError(await postTask(t.coordinator, ids[0], 'resolve', { expectedVersion: 1 }), 400, 'INVALID_INPUT');
  });

  it('receive rejects a non-uuid requestId, missing flag and malformed JSON', async () => {
    const body = validBodies.receive();
    expectError(await postTask(t.shelterA, ids[0], 'receive', { ...body, requestId: 'abc' }), 400, 'INVALID_INPUT');
    expectError(await postTask(t.shelterA, ids[0], 'receive', { ...body, remainingExpected: undefined }), 400, 'INVALID_INPUT');
    const raw = await call('POST', `/v1/tasks/${ids[0]}/claim`, { token: t.vol1, rawBody: '{bad' });
    expect(raw.statusCode).toBe(400);
  });

  it('invalid bodies leave the campaign untouched', async () => {
    const rev = await revision();
    await postTask(t.vol1, ids[0], 'claim', { expectedVersion: 1, extra: true });
    expect(await revision()).toBe(rev);
    expect((await repo.getTask(ids[0]))!.version).toBe(1);
  });

  it('stale expectedVersion is 409 VERSION_CONFLICT while the state is legal', async () => {
    await claimAndPickupHttp(t.vol1, ids[0]);
    expectError(await postTask(t.shelterA, ids[0], 'receive', { ...validBodies.receive(), expectedVersion: 1 }), 409, 'VERSION_CONFLICT');
    dataOf(await receive(t.coordinator, ids[0], 35, false));
    expectError(await postTask(t.coordinator, ids[0], 'resolve', { expectedVersion: 1, outcome: 'LOST' }), 409, 'VERSION_CONFLICT');
    expect((await repo.getTask(ids[0]))!.unresolvedQty).toBe(5);
    await act(t.coordinator, ids[0], 'resolve', { outcome: 'LOST' });
  });
});
