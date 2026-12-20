import { expect } from 'vitest';
import { assertConservation, repo, revision, uuid } from './helpers';
import { bodyOf, call, tokenFor } from './http-helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Seq = {
  tokens: Record<string, string>;
  rev: number;
  movements: number;
  tasks: Record<'oak' | 'maple' | 'pine', any>;
  plan?: any;
  availNorth: number;
};
export const VALID_STATES = ['OPEN', 'CLAIMED', 'PICKED_UP', 'PARTIALLY_RECEIVED', 'DELIVERED', 'CANCELLED'];
const PERSONAS = ['coordinator', 'vol-1', 'vol-2', 'shelter-a-op', 'shelter-b-op', 'shelter-c-op'];

export async function api(s: Seq, who: string, method: string, path: string, body?: unknown) {
  const res = await call(method, path, { token: s.tokens[who], body });
  const json = bodyOf(res);
  expect(res.statusCode, `${method} ${path}: ${res.body}`).toBeLessThan(300);
  return json as { data: any; meta: { asOf: string; revision: number } };
}
export const getBoard = async (s: Seq) => (await api(s, 'coordinator', 'GET', '/v1/board')).data;
export const stockRow = (b: any, pointId: string, sku: string) =>
  b.points.find((p: any) => p.pointId === pointId).stock.find((x: any) => x.sku === sku);
export const needRow = (b: any, needId: string) =>
  b.shelters.flatMap((x: any) => x.needs).find((n: any) => n.needId === needId);
export const taskIn = (b: any, taskId: string) => b.tasks.find((t: any) => t.taskId === taskId);
const blanketSummary = (b: any) => b.summaryBySku.find((x: any) => x.sku === 'blanket');

/** Run after every step: conservation, buckets, single claimer, valid states, movement count. */
export async function checkInvariants(s: Seq, step: string, expectedDelta: number, mutated: boolean) {
  await assertConservation();
  const c = await repo.loadCampaign();
  for (const st of c.stocks) {
    for (const v of [st.available, st.reserved, st.inTransit, st.delivered, st.lost]) expect(v, step).toBeGreaterThanOrEqual(0);
  }
  for (const t of c.tasks) {
    expect(VALID_STATES, step).toContain(t.state);
    if (t.state === 'PICKED_UP') expect(t.claimedBy, `${step} ${t.taskId}`).toBeTruthy();
  }
  const ids = c.movements.map((m) => m.movementId);
  expect(new Set(ids).size, `${step}: duplicate movement ids`).toBe(ids.length);
  if (mutated) expect(c.movements.length, `${step}: movements`).toBeGreaterThan(s.movements);
  else expect(c.movements.length, `${step}: movements`).toBe(s.movements);
  s.movements = c.movements.length;
  const rev = await revision();
  expect(rev, `${step}: revision`).toBe(s.rev + expectedDelta);
  s.rev = rev;
}

export async function step1Seed(s: Seq) {
  for (const p of PERSONAS) s.tokens[p] = await tokenFor(p);
  s.rev = await revision();
  expect(s.rev).toBe(1);
  s.movements = (await repo.loadCampaign()).movements.length;
  await checkInvariants(s, 'step1', 0, false);
}

export async function step2PlanAndApprove(s: Seq) {
  const plan = (await api(s, 'coordinator', 'POST', '/v1/plans', {})).data;
  expect(plan.inputRevision).toBe(1);
  const done = await api(s, 'coordinator', 'POST', `/v1/plans/${plan.planId}/approve`, { expectedRevision: 1 });
  expect(done.data.revision).toBe(2);
  expect(done.data.tasks).toHaveLength(6);
  const pick = (shelter: string, point: string) =>
    done.data.tasks.find((t: any) => t.sku === 'blanket' && t.shelterId === shelter && t.pointId === point);
  s.tasks = { oak: pick('shelter-a', 'point-north'), maple: pick('shelter-b', 'point-south'), pine: pick('shelter-c', 'point-north') };
  for (const t of Object.values(s.tasks)) expect(t, 'blanket task found').toBeTruthy();
  expect(s.tasks.pine.taskId.endsWith('-03')).toBe(true);
  await checkInvariants(s, 'step2', 1, true);
}

async function claimPickup(s: Seq, who: string, t: any) {
  const claimed = await api(s, who, 'POST', `/v1/tasks/${t.taskId}/claim`, { expectedVersion: t.version });
  expect(claimed.data.task.state).toBe('CLAIMED');
  await checkInvariants(s, `claim ${who}`, 0, false);
  const picked = await api(s, who, 'POST', `/v1/tasks/${t.taskId}/pickup`, { expectedVersion: claimed.data.task.version });
  expect(picked.data.task.state).toBe('PICKED_UP');
  expect(picked.data.revision).toBe(s.rev + 1);
  await checkInvariants(s, `pickup ${who}`, 1, true);
}

export async function step3ClaimPickup(s: Seq) {
  await claimPickup(s, 'vol-1', s.tasks.oak);
  await claimPickup(s, 'vol-2', s.tasks.maple);
  const b = await getBoard(s);
  expect(taskIn(b, s.tasks.oak.taskId).claimedBy).not.toBe(taskIn(b, s.tasks.maple.taskId).claimedBy);
}

export async function step4UrgentNeed(s: Seq) {
  const need = needRow(await getBoard(s), 'shelter-c__blanket');
  const res = await api(s, 'shelter-c-op', 'PATCH', '/v1/needs/shelter-c__blanket', { requested: 130, urgent: true, expectedVersion: need.version });
  expect(res.meta.revision).toBe(s.rev + 1);
  await checkInvariants(s, 'step4', 1, false);
  const b = await getBoard(s);
  expect(needRow(b, 'shelter-c__blanket')).toMatchObject({ requested: 130, urgent: true });
  for (const t of [s.tasks.oak, s.tasks.maple]) expect(taskIn(b, t.taskId).state).toBe('PICKED_UP');
}

export async function step5CancelPine(s: Seq) {
  const before = stockRow(await getBoard(s), 'point-north', 'blanket').available;
  const res = await api(s, 'coordinator', 'POST', `/v1/tasks/${s.tasks.pine.taskId}/cancel`, {
    expectedVersion: s.tasks.pine.version, reason: 'Pine reprioritised',
  });
  expect(res.data.task.state).toBe('CANCELLED');
  expect(res.data.revision).toBe(s.rev + 1);
  await checkInvariants(s, 'step5', 1, true);
  const b = await getBoard(s);
  const after = stockRow(b, 'point-north', 'blanket').available;
  expect(after).toBe(before + s.tasks.pine.quantity);
  expect(after).toBe(40);
  expect(needRow(b, 'shelter-c__blanket').committed).toBe(0);
}

export async function step6RevisedPlan(s: Seq) {
  const b = await getBoard(s);
  const plan = (await api(s, 'coordinator', 'POST', '/v1/plans', { sku: 'blanket' })).data;
  expect(plan.inputRevision).toBe(s.rev);
  const proposed = plan.transfers.filter((t: any) => t.sku === 'blanket').reduce((a: number, t: any) => a + t.quantity, 0);
  expect(proposed).toBeLessThanOrEqual(blanketSummary(b).available);
  const rows = plan.perShelter.filter((r: any) => r.sku === 'blanket');
  expect(rows.find((r: any) => r.shelterId === 'shelter-c').proposed).toBeGreaterThan(0);
  expect(plan.bundles[0].shelterId).toBe('shelter-c');
  for (const p of b.points) {
    const out = plan.transfers.filter((t: any) => t.pointId === p.pointId).reduce((a: number, t: any) => a + t.quantity, 0);
    expect(out, `transfers from ${p.pointId}`).toBeLessThanOrEqual(stockRow(b, p.pointId, 'blanket').available);
  }
  const locked = b.points.filter((p: any) => stockRow(b, p.pointId, 'blanket').inTransit > 0 && stockRow(b, p.pointId, 'blanket').available === 0);
  for (const p of locked) expect(plan.transfers.some((t: any) => t.pointId === p.pointId)).toBe(false);
  await checkInvariants(s, 'step6 generate', 0, false);
  const done = await api(s, 'coordinator', 'POST', `/v1/plans/${plan.planId}/approve`, { expectedRevision: s.rev });
  expect(done.data.revision).toBe(s.rev + 1);
  s.plan = plan;
  await checkInvariants(s, 'step6 approve', 1, true);
}

export async function step7PartialReceive(s: Seq) {
  const t = taskIn(await getBoard(s), s.tasks.oak.taskId);
  const res = await api(s, 'shelter-a-op', 'POST', `/v1/tasks/${t.taskId}/receive`, {
    receivedQuantity: 35, remainingExpected: false, expectedVersion: t.version, requestId: uuid(),
  });
  expect(res.data.revision).toBe(s.rev + 1);
  expect(res.data.task).toMatchObject({ state: 'PARTIALLY_RECEIVED', unresolvedQty: 5 });
  const n = res.data.need;
  expect(n).toMatchObject({ delivered: 35, committed: 0 });
  expect(n.actionable).toBe(n.requested - n.delivered - n.committed);
  await checkInvariants(s, 'step7', 1, true);
  s.availNorth = stockRow(await getBoard(s), 'point-north', 'blanket').available;
}

export async function step8Resolve(s: Seq) {
  const t = taskIn(await getBoard(s), s.tasks.oak.taskId);
  const res = await api(s, 'coordinator', 'POST', `/v1/tasks/${t.taskId}/resolve`, { outcome: 'RETURNED', expectedVersion: t.version });
  expect(res.data.task.unresolvedQty).toBe(0);
  expect(res.data.revision).toBe(s.rev + 1);
  await checkInvariants(s, 'step8', 1, true);
  expect(stockRow(await getBoard(s), 'point-north', 'blanket').available).toBe(s.availNorth + 5);
}

export async function finalBoardCheck(s: Seq) {
  const b = await getBoard(s);
  const total = (sku: string) => b.points.reduce((a: number, p: any) => {
    const r = stockRow(b, p.pointId, sku);
    return a + r.available + r.reserved + r.inTransit + r.delivered + r.lost;
  }, 0);
  expect(total('blanket')).toBe(120);
  expect(total('jacket')).toBe(30);
  expect(blanketSummary(b).delivered).toBe(35);
  for (const t of b.tasks) expect(VALID_STATES).toContain(t.state);
  const claimers = new Map<string, Set<string>>();
  for (const m of (await repo.loadCampaign()).movements.filter((x: any) => x.type === 'PICKUP')) {
    const set = claimers.get(m.taskId as string) ?? new Set();
    set.add(m.actorId as string);
    claimers.set(m.taskId as string, set);
  }
  for (const set of claimers.values()) expect(set.size).toBe(1);
}
