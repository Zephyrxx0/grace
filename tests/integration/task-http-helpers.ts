import { expect } from 'vitest';
import type { HttpResponse } from '../../apps/api/src/http';
import { repo, uuid } from './helpers';
import { bodyOf, call, tokenFor } from './http-helpers';

export type Tokens = Record<'coordinator' | 'vol1' | 'vol2' | 'shelterA' | 'shelterB' | 'shelterC', string>;

export async function signInAll(): Promise<Tokens> {
  const [coordinator, vol1, vol2, shelterA, shelterB, shelterC] = (await Promise.all(
    ['coordinator', 'vol-1', 'vol-2', 'shelter-a-op', 'shelter-b-op', 'shelter-c-op'].map(tokenFor),
  )) as [string, string, string, string, string, string];
  return { coordinator, vol1, vol2, shelterA, shelterB, shelterC };
}

/** Generate + approve a blanket plan over HTTP; returns task ids [north->Oak, south->Maple, north->Pine]. */
export type TaskIds = [string, string, string];

export async function approveBlankets(token: string): Promise<TaskIds> {
  const plan = bodyOf(await call('POST', '/v1/plans', { token, body: { sku: 'blanket' } })).data;
  const res = await call('POST', `/v1/plans/${plan.planId}/approve`, { token, body: { expectedRevision: 1 } });
  expect(res.statusCode).toBe(200);
  return bodyOf(res).data.taskIds;
}

export const postTask = (token: string, taskId: string, action: string, body?: unknown) =>
  call('POST', `/v1/tasks/${taskId}/${action}`, { token, body });

export async function versionOf(taskId: string): Promise<number> {
  return (await repo.getTask(taskId))!.version;
}

/** Post an action using the task's current version unless `extra` overrides it. */
export async function act(token: string, taskId: string, action: string, extra: Record<string, unknown> = {}) {
  return postTask(token, taskId, action, { expectedVersion: await versionOf(taskId), ...extra });
}

export const receive = (token: string, taskId: string, receivedQuantity: number, remainingExpected: boolean) =>
  act(token, taskId, 'receive', { receivedQuantity, remainingExpected, requestId: uuid() });

export async function claimAndPickupHttp(token: string, taskId: string) {
  expect((await act(token, taskId, 'claim')).statusCode).toBe(200);
  expect((await act(token, taskId, 'pickup')).statusCode).toBe(200);
}

export function expectError(res: HttpResponse, status: number, code: string) {
  expect(res.statusCode).toBe(status);
  const err = bodyOf(res).error;
  expect(err.code).toBe(code);
  return err;
}

export const dataOf = (res: HttpResponse) => {
  expect(res.statusCode).toBe(200);
  return bodyOf(res).data;
};
