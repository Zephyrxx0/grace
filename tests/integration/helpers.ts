import { PERSONAS } from '@grace/contracts';
import { beforeAll, beforeEach, expect } from 'vitest';
import { createRepository, type Actor } from '../../apps/api/src/repo';
import { createDocClient } from '../../apps/api/src/repo/client';
import { AppError } from '../../apps/api/src/errors';
import { ensureTable } from '../../scripts/lib/ensure-table';
import { deleteCampaignItems, seedCampaign } from '../../scripts/lib/seed-core';

export const TABLE = 'grace-test';
const endpoint = process.env.DYNAMODB_ENDPOINT ?? 'http://localhost:8000';
process.env.AWS_ACCESS_KEY_ID ??= 'local';
process.env.AWS_SECRET_ACCESS_KEY ??= 'local';

export const doc = createDocClient({ endpoint, region: 'ap-south-1' });
export const repo = createRepository({ tableName: TABLE, docClient: doc });

export function actorOf(personaId: string): Actor {
  const p = PERSONAS.find((x) => x.personaId === personaId);
  if (!p) throw new Error(`unknown persona ${personaId}`);
  return { sub: p.personaId, role: p.role, displayName: p.displayName, shelterId: p.shelterId };
}
export const coordinator = actorOf('coordinator');
export const vol1 = actorOf('vol-1');
export const vol2 = actorOf('vol-2');
export const shelterA = actorOf('shelter-a-op');
export const shelterB = actorOf('shelter-b-op');

/** Table exists once; the campaign partition is reset before every test. */
export function useFreshCampaign(): void {
  beforeAll(() => ensureTable(doc, TABLE));
  beforeEach(async () => {
    await deleteCampaignItems(doc, TABLE);
    await seedCampaign(doc, TABLE);
  });
}

export const uuid = () => crypto.randomUUID();

export async function expectCode(promise: Promise<unknown>, code: string): Promise<AppError> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).code).toBe(code);
  return err as AppError;
}

export async function assertConservation(): Promise<void> {
  const c = await repo.loadCampaign();
  for (const s of c.stocks) {
    const buckets = [s.available, s.reserved, s.inTransit, s.delivered, s.lost];
    expect(buckets.every((b) => b >= 0), `negative bucket in ${s.pointId}/${s.sku}`).toBe(true);
    expect(buckets.reduce((a, b) => a + b, 0), `conservation ${s.pointId}/${s.sku}`).toBe(s.receivedTotal);
  }
  for (const n of c.needs) expect(n.committed).toBeGreaterThanOrEqual(0);
}

export async function revision(): Promise<number> {
  return (await repo.getMeta())!.revision;
}

export async function stockOf(pointId: string, sku: string) {
  return (await repo.getStock(pointId, sku))!;
}

export async function needOf(shelterId: string, sku: string) {
  return (await repo.getNeed(`${shelterId}__${sku}`))!;
}

/** Generate and approve a plan (fixture blankets by default). */
export async function approvePlanFor(sku: string | undefined = 'blanket') {
  const plan = await repo.createPlan(coordinator, sku ? { sku } : {});
  return repo.approvePlan(coordinator, plan.planId, { expectedRevision: plan.inputRevision });
}

export async function claimAndPickup(taskId: string, actor: Actor = vol1) {
  const claimed = await repo.claimTask(actor, taskId, { expectedVersion: 1 });
  return repo.pickupTask(actor, taskId, { expectedVersion: claimed.task.version });
}

export async function receiveOf(taskId: string, receivedQuantity: number, remainingExpected: boolean, actor: Actor = coordinator) {
  const task = (await repo.getTask(taskId))!;
  return repo.receiveTask(actor, taskId, {
    receivedQuantity, remainingExpected, expectedVersion: task.version, requestId: uuid(),
  });
}

/** Approve blankets, pick up task 1 (north -> shelter-a, 40 units). */
export async function pickedUpFirstTask() {
  const { tasks } = await approvePlanFor('blanket');
  const taskId = (tasks[0] as { taskId: string }).taskId;
  await claimAndPickup(taskId);
  return taskId;
}
