import { describe, expect, it } from 'vitest';
import { assertConservation, needOf, repo, stockOf, useFreshCampaign, uuid } from './helpers';
import { bodyOf, call, tokenFor } from './http-helpers';

useFreshCampaign();

const generate = async (body?: unknown, rawBody?: string) =>
  call('POST', '/v1/plans', { token: await tokenFor('coordinator'), body, rawBody });
const approve = async (planId: string, expectedRevision: number, persona = 'coordinator') =>
  call('POST', `/v1/plans/${planId}/approve`, { token: await tokenFor(persona), body: { expectedRevision } });
const board = async () => bodyOf(await call('GET', '/v1/board', { token: await tokenFor('coordinator') })).data;
const newPlan = async (sku?: string) => bodyOf(await generate(sku ? { sku } : undefined)).data;
const stockOnBoard = (b: any, pointId: string, sku: string) =>
  b.points.find((p: any) => p.pointId === pointId).stock.find((s: any) => s.sku === sku);
const needOnBoard = (b: any, needId: string) => b.shelters.flatMap((s: any) => s.needs).find((n: any) => n.needId === needId);
const expectError = (res: { statusCode: number; body?: string }, status: number, code: string) => {
  expect(res.statusCode).toBe(status);
  expect(bodyOf(res as never).error.code).toBe(code);
};

describe('POST /v1/plans', () => {
  it('T02 generates a draft without mutating, then approves it', async () => {
    const before = await board();
    const res = await generate();
    expect(res.statusCode).toBe(201);
    const plan = bodyOf(res).data;
    expect(plan).toMatchObject({ status: 'DRAFT', effectiveStatus: 'DRAFT' });
    expect(plan.bundles).toHaveLength(6);
    expect(plan.metricsBySku.reduce((a: number, m: any) => a + m.estimatedKm, 0)).toBe(24);
    for (const row of plan.perShelter) expect(row.explanation.length).toBeGreaterThan(0);
    const after = await board();
    expect(after.campaign.revision).toBe(before.campaign.revision);
    expect(after.points).toEqual(before.points);

    const done = await approve(plan.planId, 1);
    expect(done.statusCode).toBe(200);
    const data = bodyOf(done).data;
    expect(data.taskIds).toHaveLength(6);
    expect(data.revision).toBe(2);
    expect(data.summary).toMatchObject({ tasksCreated: 6, stockUpdates: 4, needUpdates: 5 });
    await assertConservation();
  });

  it('T02 leaves the expected reservations on the board', async () => {
    await approve((await newPlan()).planId, 1);
    const b = await board();
    expect(b.tasks).toHaveLength(6);
    expect(b.tasks.every((t: any) => t.state === 'OPEN')).toBe(true);
    expect(stockOnBoard(b, 'point-north', 'blanket').reserved).toBe(80);
    expect(stockOnBoard(b, 'point-south', 'blanket').reserved).toBe(40);
    expect(stockOnBoard(b, 'point-north', 'jacket').reserved).toBe(18);
    expect(stockOnBoard(b, 'point-south', 'jacket').reserved).toBe(12);
    const committed = (id: string) => needOnBoard(b, id).committed;
    expect(['a', 'b', 'c'].map((s) => committed(`shelter-${s}__blanket`))).toEqual([40, 40, 40]);
    expect(['shelter-a__jacket', 'shelter-b__jacket'].map(committed)).toEqual([15, 15]);
  });

  it('scopes to one sku and leaves jackets untouched on approval', async () => {
    const res = await generate({ sku: 'blanket' });
    expect(res.statusCode).toBe(201);
    const plan = bodyOf(res).data;
    expect(plan.bundles).toHaveLength(3);
    expect(plan.scope).toEqual({ sku: 'blanket' });
    expect((await approve(plan.planId, 1)).statusCode).toBe(200);
    expect(await stockOf('point-north', 'jacket')).toMatchObject({ reserved: 0 });
    expect((await needOf('shelter-a', 'jacket')).committed).toBe(0);
    await assertConservation();
  });

  it('rejects bad generate bodies with 400', async () => {
    for (const body of [{ sku: 'nope' }, { foo: 1 }]) expect((await generate(body)).statusCode).toBe(400);
    expect((await generate(undefined, '{bad')).statusCode).toBe(400);
  });

  it('refuses a volunteer on both planning routes', async () => {
    const token = await tokenFor('vol-1');
    expect((await call('POST', '/v1/plans', { token })).statusCode).toBe(403);
    const res = await call('POST', '/v1/plans/x/approve', { token, body: { expectedRevision: 1 } });
    expect(res.statusCode).toBe(403);
  });
});

describe('POST /v1/plans/:planId/approve', () => {
  it('serialises two concurrent approvals', async () => {
    const plan = await newPlan('blanket');
    const results = await Promise.all([approve(plan.planId, 1), approve(plan.planId, 1)]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const loser = results.find((r) => r.statusCode === 409)!;
    expect(['STALE_PLAN', 'INVALID_TRANSITION']).toContain(bodyOf(loser).error.code);
    const c = await repo.loadCampaign();
    expect(c.tasks).toHaveLength(3);
    expect(c.movements.filter((m) => m.type === 'PLAN_APPROVED')).toHaveLength(3);
    expect((await stockOf('point-north', 'blanket')).reserved).toBe(80);
    await assertConservation();
  });

  it('maps unknown, wrong-revision and repeated approvals to errors', async () => {
    expect((await approve(uuid(), 1)).statusCode).toBe(404);
    const plan = await newPlan('blanket');
    const wrong = await approve(plan.planId, 5);
    expectError(wrong, 409, 'STALE_PLAN');
    expect(bodyOf(wrong).error.details.currentRevision).toBe(1);
    expect((await approve(plan.planId, 1)).statusCode).toBe(200);
    expectError(await approve(plan.planId, 2), 409, 'INVALID_TRANSITION');
    await assertConservation();
  });

  it('returns 422 EMPTY_PLAN once everything is committed', async () => {
    expect((await approve((await newPlan()).planId, 1)).statusCode).toBe(200);
    const res = await generate();
    expect(res.statusCode).toBe(201);
    const empty = bodyOf(res).data;
    expect(empty.bundles).toEqual([]);
    expectError(await approve(empty.planId, 2), 422, 'EMPTY_PLAN');
    await assertConservation();
  });
});
