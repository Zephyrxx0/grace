import { describe, expect, it } from 'vitest';
import { assertConservation, needOf, repo, revision, stockOf, useFreshCampaign, uuid } from './helpers';
import { bodyOf, call, tokenFor } from './http-helpers';

useFreshCampaign();

const receiveBody = (over: Record<string, unknown> = {}) => ({
  pointId: 'point-north', sku: 'blanket', quantity: 20, requestId: uuid(), ...over,
});

async function receive(persona: string, body: unknown) {
  return call('POST', '/v1/stock/receive', { token: await tokenFor(persona), body });
}

async function northBlanketOnBoard(): Promise<number> {
  const board = bodyOf(await call('GET', '/v1/board', { token: await tokenFor('coordinator') })).data;
  const north = board.points.find((p: { pointId: string }) => p.pointId === 'point-north');
  return north.stock.find((s: { sku: string }) => s.sku === 'blanket').available;
}

describe('POST /v1/stock/receive', () => {
  it('T01 receives stock as coordinator and the board reflects it', async () => {
    const res = await receive('coordinator', receiveBody());
    expect(res.statusCode).toBe(200);
    const body = bodyOf(res);
    expect(body.data.stock).toMatchObject({ pointId: 'point-north', sku: 'blanket', available: 100, receivedTotal: 100 });
    expect(body.data.movement.type).toBe('RECEIVE_STOCK');
    expect(body.data.revision).toBe(2);
    expect(body.meta.revision).toBe(2);
    expect(await northBlanketOnBoard()).toBe(100);
    await assertConservation();
  });

  it('rejects volunteer and shelter, and checks role before body', async () => {
    for (const p of ['vol-1', 'shelter-a-op']) {
      expect((await receive(p, receiveBody())).statusCode).toBe(403);
    }
    expect((await receive('vol-1', { nonsense: true })).statusCode).toBe(403);
    expect((await stockOf('point-north', 'blanket')).available).toBe(80);
    expect(await revision()).toBe(1);
  });

  it('rejects invalid bodies with 400 INVALID_INPUT', async () => {
    const bad = [{ quantity: 0 }, { quantity: -1 }, { quantity: 1.5 }, { requestId: 'nope' }, { extra: 1 }, { sku: 'sock' }];
    for (const over of bad) {
      const res = await receive('coordinator', receiveBody(over));
      expect(res.statusCode, JSON.stringify(over)).toBe(400);
      expect(bodyOf(res).error.code).toBe('INVALID_INPUT');
    }
    expect((await stockOf('point-north', 'blanket')).available).toBe(80);
  });

  it('returns 404 for an unknown point', async () => {
    const res = await receive('coordinator', receiveBody({ pointId: 'nowhere' }));
    expect(res.statusCode).toBe(404);
  });

  it('rejects a repeated requestId with 409 DUPLICATE_REQUEST', async () => {
    const body = receiveBody();
    expect((await receive('coordinator', body)).statusCode).toBe(200);
    const again = await receive('coordinator', body);
    expect(again.statusCode).toBe(409);
    expect(bodyOf(again).error.code).toBe('DUPLICATE_REQUEST');
    expect((await stockOf('point-north', 'blanket')).available).toBe(100);
    await assertConservation();
  });
});

const patchNeed = async (persona: string, needId: string, body: unknown) =>
  call('PATCH', `/v1/needs/${needId}`, { token: await tokenFor(persona), body });
const postNeed = async (persona: string, body: unknown) =>
  call('POST', '/v1/needs', { token: await tokenFor(persona), body });

describe('PATCH /v1/needs/:needId', () => {
  it('rejects malformed patches and needIds with 400', async () => {
    const id = 'shelter-a__blanket';
    for (const body of [{ expectedVersion: 1, foo: 1 }, { expectedVersion: 1 }, { requested: 5, expectedVersion: '1' }]) {
      expect((await patchNeed('shelter-a-op', id, body)).statusCode).toBe(400);
    }
    expect((await patchNeed('coordinator', 'abc', { requested: 5, expectedVersion: 1 })).statusCode).toBe(400);
  });

  it('enforces shelter ownership and lets the coordinator patch any need', async () => {
    const other = await patchNeed('shelter-a-op', 'shelter-b__blanket', { requested: 5, expectedVersion: 1 });
    expect(other.statusCode).toBe(403);
    const res = await patchNeed('coordinator', 'shelter-b__blanket', { requested: 90, expectedVersion: 1 });
    expect(res.statusCode).toBe(200);
    expect((await needOf('shelter-b', 'blanket')).requested).toBe(90);
    await assertConservation();
  });

  it('returns 409 VERSION_CONFLICT for a stale expectedVersion', async () => {
    const ok = await patchNeed('shelter-a-op', 'shelter-a__blanket', { requested: 90, expectedVersion: 1 });
    expect(ok.statusCode).toBe(200);
    const stale = await patchNeed('shelter-a-op', 'shelter-a__blanket', { requested: 80, expectedVersion: 1 });
    expect(stale.statusCode).toBe(409);
    expect(bodyOf(stale).error.code).toBe('VERSION_CONFLICT');
    await assertConservation();
  });
});

describe('POST /v1/needs', () => {
  it('rejects an existing pair with 409 INVALID_TRANSITION', async () => {
    const res = await postNeed('coordinator', { shelterId: 'shelter-a', sku: 'blanket', requested: 5 });
    expect(res.statusCode).toBe(409);
    expect(bodyOf(res).error.code).toBe('INVALID_TRANSITION');
  });

  it('enforces ownership and requires shelterId for the coordinator', async () => {
    expect((await postNeed('shelter-b-op', { shelterId: 'shelter-a', sku: 'jacket', requested: 5 })).statusCode).toBe(403);
    expect((await postNeed('coordinator', { sku: 'jacket', requested: 5 })).statusCode).toBe(400);
  });

  it('creates a new need as coordinator', async () => {
    const res = await postNeed('coordinator', { shelterId: 'shelter-c', sku: 'jacket', requested: 12 });
    expect(res.statusCode).toBe(201);
    const body = bodyOf(res);
    expect(body.data.actionable).toBe(12);
    expect(body.data.revision).toBe(2);
    expect(await revision()).toBe(2);
    expect(await repo.getNeed('shelter-c__jacket')).toMatchObject({ requested: 12 });
    await assertConservation();
  });
});
