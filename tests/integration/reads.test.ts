import { describe, expect, it } from 'vitest';
import { verifyToken } from '../../apps/api/src/auth/session';
import { approvePlanFor, repo, useFreshCampaign, vol1 } from './helpers';
import { bodyOf, call, makeDeps, SECRET, tokenFor } from './http-helpers';

useFreshCampaign();

describe('public routes', () => {
  it('health and personas', async () => {
    const health = await call('GET', '/v1/health');
    expect(health.statusCode).toBe(200);
    expect(bodyOf(health)).toEqual({ data: { status: 'ok', demoMode: true } });
    const personas = bodyOf(await call('GET', '/v1/session/personas')).data;
    expect(personas).toHaveLength(6);
    expect(Object.keys(personas[0]).sort()).toEqual(['displayName', 'personaId', 'role', 'shelterId']);
  });

  it('hides the demo surface when demo mode is off', async () => {
    const deps = makeDeps({ demoMode: false });
    expect((await call('GET', '/v1/session/personas', { deps })).statusCode).toBe(404);
    expect((await call('POST', '/v1/session', { deps, body: { personaId: 'coordinator' } })).statusCode).toBe(404);
  });

  it('issues a verifiable token and rejects unknown personas or fields', async () => {
    const res = await call('POST', '/v1/session', { body: { personaId: 'coordinator' } });
    const { token, persona } = bodyOf(res).data;
    expect(persona.role).toBe('COORDINATOR');
    expect(verifyToken(token, SECRET)).toMatchObject({ sub: 'coordinator', role: 'COORDINATOR' });
    expect((await call('POST', '/v1/session', { body: { personaId: 'nobody' } })).statusCode).toBe(400);
    expect((await call('POST', '/v1/session', { body: { personaId: 'coordinator', role: 'x' } })).statusCode).toBe(400);
    expect((await call('POST', '/v1/session', { rawBody: '{bad' })).statusCode).toBe(400);
    expect((await call('POST', '/v1/session/logout')).statusCode).toBe(204);
  });

  it('returns 404 envelopes for unknown paths and methods', async () => {
    for (const [m, p] of [['GET', '/v1/nope'], ['DELETE', '/v1/board'], ['POST', '/v1/health']] as const) {
      const res = await call(m, p);
      expect(res.statusCode).toBe(404);
      expect(bodyOf(res).error.code).toBe('NOT_FOUND');
    }
  });
});

describe('GET /v1/board', () => {
  it('requires a valid token and the coordinator role', async () => {
    expect((await call('GET', '/v1/board')).statusCode).toBe(401);
    expect((await call('GET', '/v1/board', { token: 'garbage' })).statusCode).toBe(401);
    expect((await call('GET', '/v1/board', { token: await tokenFor('vol-1') })).statusCode).toBe(403);
    expect((await call('GET', '/v1/board', { token: await tokenFor('shelter-a-op') })).statusCode).toBe(403);
  });

  it('returns the fixture board with the standard envelope', async () => {
    const body = bodyOf(await call('GET', '/v1/board/', { token: await tokenFor('coordinator') }));
    expect(body.meta).toEqual({ asOf: '2025-01-01T10:00:00.000Z', revision: 1 });
    const { data } = body;
    expect(data.points).toHaveLength(2);
    expect(data.shelters).toHaveLength(3);
    expect(data.shelters.flatMap((s: { needs: unknown[] }) => s.needs)).toHaveLength(5);
    expect(data.summaryBySku).toMatchObject([
      { sku: 'blanket', available: 120, requested: 300, actionable: 300, minCoveragePermille: 0 },
      { sku: 'jacket', available: 30, requested: 35, actionable: 35, minCoveragePermille: 0 },
    ]);
    expect(data.plans).toEqual({ latestDraft: null, latestApproved: null });
    expect(data.tasks).toEqual([]);
    expect(data.activity).toHaveLength(4);
    expect(data.activity.every((m: { type: string }) => m.type === 'RECEIVE_STOCK')).toBe(true);
  });
});

describe('opening stock ledger', () => {
  it('shows four descriptive opening movements older than the board time', async () => {
    const body = bodyOf(await call('GET', '/v1/board', { token: await tokenFor('coordinator') }));
    const { activity, summaryBySku } = body.data;
    const seededAt = (await repo.getMeta())!.updatedAt;
    expect(activity).toHaveLength(4);
    for (const m of activity) {
      expect(m).toMatchObject({ type: 'RECEIVE_STOCK', actorId: 'coordinator', actorRole: 'COORDINATOR', actorName: 'Maya (Coordinator)' });
      expect(m.note).toMatch(/opening stock/i);
      expect(m.bucketDeltas.available).toBe(m.quantity);
      expect(m.bucketDeltas.available).toBeGreaterThan(0);
      expect(m.bucketDeltas.reserved + m.bucketDeltas.inTransit + m.bucketDeltas.delivered + m.bucketDeltas.lost).toBe(0);
      expect(m.occurredAt < seededAt).toBe(true);
    }
    const times = activity.map((m: { occurredAt: string }) => m.occurredAt);
    expect(times).toEqual([...times].sort().reverse());
    expect(new Set(times).size).toBe(4);
    expect(summaryBySku[0]).toMatchObject({ sku: 'blanket', available: 120, requested: 300 });
  });

  it('does not change stock, revision or summaries', async () => {
    const meta = await repo.getMeta();
    expect(meta?.revision).toBe(1);
    const c = await repo.loadCampaign();
    expect(c.stocks.map((s) => s.available)).toEqual([80, 18, 40, 12]);
    expect(c.stocks.every((s) => s.receivedTotal === s.available)).toBe(true);
  });
});

describe('GET /v1/shelter', () => {
  it('shows only the operator\'s own shelter', async () => {
    const res = await call('GET', '/v1/shelter', { token: await tokenFor('shelter-a-op') });
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res).data.needs.map((n: { needId: string }) => n.needId)).toEqual(['shelter-a__blanket', 'shelter-a__jacket']);
    expect(res.body).not.toMatch(/shelter-b|shelter-c/);
  });

  it('is closed to other roles', async () => {
    for (const p of ['coordinator', 'vol-1']) {
      expect((await call('GET', '/v1/shelter', { token: await tokenFor(p) })).statusCode).toBe(403);
    }
  });
});

describe('GET /v1/volunteer/tasks', () => {
  it('is empty before any plan and closed to other roles', async () => {
    const res = await call('GET', '/v1/volunteer/tasks', { token: await tokenFor('vol-1') });
    expect(bodyOf(res).data).toEqual({ open: [], mine: [] });
    expect((await call('GET', '/v1/volunteer/tasks', { token: await tokenFor('coordinator') })).statusCode).toBe(403);
  });

  it('moves a claimed task from open to the claimant\'s mine only', async () => {
    const { tasks } = await approvePlanFor('blanket');
    const t1 = await tokenFor('vol-1');
    const t2 = await tokenFor('vol-2');
    const before = bodyOf(await call('GET', '/v1/volunteer/tasks', { token: t1 })).data;
    expect(before.open).toHaveLength(3);
    expect(before.open[0]).toMatchObject({ pointName: expect.any(String), shelterName: expect.any(String), distanceKm: expect.any(Number) });
    const taskId = (tasks[0] as { taskId: string }).taskId;
    await repo.claimTask(vol1, taskId, { expectedVersion: 1 });
    const mine = bodyOf(await call('GET', '/v1/volunteer/tasks', { token: t1 })).data;
    expect(mine.open).toHaveLength(2);
    expect(mine.mine.map((t: { taskId: string }) => t.taskId)).toEqual([taskId]);
    const other = bodyOf(await call('GET', '/v1/volunteer/tasks', { token: t2 })).data;
    expect(other.mine).toEqual([]);
    expect(other.open).toHaveLength(2);
  });
});

describe('GET /v1/activity', () => {
  it('returns the newest movements first and validates limit', async () => {
    await approvePlanFor('blanket');
    const token = await tokenFor('coordinator');
    const res = bodyOf(await call('GET', '/v1/activity', { token, query: { limit: '2' } }));
    expect(res.data.movements).toHaveLength(2);
    const [a, b] = res.data.movements;
    expect(a.occurredAt >= b.occurredAt).toBe(true);
    for (const bad of ['abc', '0', '201', '1.5']) {
      expect((await call('GET', '/v1/activity', { token, query: { limit: bad } })).statusCode).toBe(400);
    }
    expect((await call('GET', '/v1/activity', { token: await tokenFor('vol-1') })).statusCode).toBe(403);
  });
});
