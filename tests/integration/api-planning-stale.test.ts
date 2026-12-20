import { describe, expect, it } from 'vitest';
import { assertConservation, needOf, repo, stockOf, useFreshCampaign, uuid } from './helpers';
import { bodyOf, call, tokenFor } from './http-helpers';

useFreshCampaign();

const generate = async (sku = 'blanket') =>
  bodyOf(await call('POST', '/v1/plans', { token: await tokenFor('coordinator'), body: { sku } })).data;
const approve = async (planId: string, expectedRevision: number) =>
  call('POST', `/v1/plans/${planId}/approve`, { token: await tokenFor('coordinator'), body: { expectedRevision } });
const patchNeed = async (persona: string, needId: string, body: unknown) =>
  call('PATCH', `/v1/needs/${needId}`, { token: await tokenFor(persona), body });

describe('stale drafts', () => {
  it('T04 a need change makes the old draft stale', async () => {
    const plan = await generate();
    const patched = await patchNeed('coordinator', 'shelter-a__blanket', { requested: 90, expectedVersion: 1 });
    expect(patched.statusCode).toBe(200);
    const res = await approve(plan.planId, plan.inputRevision);
    expect(res.statusCode).toBe(409);
    expect(bodyOf(res).error.code).toBe('STALE_PLAN');
    expect((await repo.loadCampaign()).tasks).toHaveLength(0);
    expect((await stockOf('point-north', 'blanket')).available).toBe(80);
    await assertConservation();
  });

  it('T05 a stock receipt makes the old draft stale and stays recorded', async () => {
    const plan = await generate();
    const token = await tokenFor('coordinator');
    const body = { pointId: 'point-north', sku: 'blanket', quantity: 20, requestId: uuid() };
    expect((await call('POST', '/v1/stock/receive', { token, body })).statusCode).toBe(200);
    const res = await approve(plan.planId, plan.inputRevision);
    expect(res.statusCode).toBe(409);
    expect(bodyOf(res).error.code).toBe('STALE_PLAN');
    expect((await stockOf('point-north', 'blanket')).available).toBe(100);
    await assertConservation();
  });

  it('T16 lowering a committed need over-commits it and stales the draft', async () => {
    const first = await generate();
    expect((await approve(first.planId, 1)).statusCode).toBe(200);
    const draft = await generate();
    const version = (await needOf('shelter-a', 'blanket')).version;
    const res = await patchNeed('shelter-a-op', 'shelter-a__blanket', { requested: 30, expectedVersion: version });
    expect(res.statusCode).toBe(200);
    const data = bodyOf(res).data;
    expect(data.overCommitted).toBe(true);
    expect(data.actionable).toBe(0);
    expect(data.impact.newActionable).toBe(0);
    const c = await repo.loadCampaign();
    expect(c.tasks).toHaveLength(3);
    expect((await stockOf('point-north', 'blanket')).reserved).toBe(80);
    const board = bodyOf(await call('GET', '/v1/board', { token: await tokenFor('coordinator') })).data;
    expect(board.plans.latestDraft.planId).toBe(draft.planId);
    expect(board.plans.latestDraft.effectiveStatus).toBe('STALE');
    await assertConservation();
  });

  it('refuses a volunteer on stock and need routes', async () => {
    const token = await tokenFor('vol-1');
    const stock = { pointId: 'point-north', sku: 'blanket', quantity: 1, requestId: uuid() };
    expect((await call('POST', '/v1/stock/receive', { token, body: stock })).statusCode).toBe(403);
    expect((await call('POST', '/v1/needs', { token, body: { shelterId: 'shelter-c', sku: 'jacket', requested: 1 } })).statusCode).toBe(403);
    const res = await call('PATCH', '/v1/needs/shelter-a__blanket', { token, body: { requested: 1, expectedVersion: 1 } });
    expect(res.statusCode).toBe(403);
  });
});
