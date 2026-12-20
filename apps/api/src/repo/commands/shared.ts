import type { StockRecord, NeedRecord } from '@grace/domain';
import { AppError } from '../../errors';
import { getMovement, getNeed, getStock, getTask, requireMeta } from '../read';
import type { NeedRow, RepoContext, StockRow, TaskRow } from '../types';

export type Ctx = RepoContext;

export type TaskBundle = { task: TaskRow; stock: StockRow; need: NeedRow; revision: number };

/** Load a task with the stock row and need it affects. */
export async function loadTaskBundle(ctx: Ctx, taskId: string): Promise<TaskBundle | null> {
  const task = await getTask(ctx, taskId);
  if (!task) return null;
  const [stock, need, meta] = await Promise.all([
    getStock(ctx, task.pointId, task.sku),
    getNeed(ctx, `${task.shelterId}__${task.sku}`),
    requireMeta(ctx),
  ]);
  if (!stock || !need) throw new AppError('INTERNAL_ERROR', 'Task references missing stock or need');
  return { task, stock, need, revision: meta.revision };
}

export async function requireTaskBundle(ctx: Ctx, taskId: string): Promise<TaskBundle> {
  const bundle = await loadTaskBundle(ctx, taskId);
  if (!bundle) throw new AppError('NOT_FOUND', 'Task not found');
  return bundle;
}

/** Merge domain-computed rows back over the persisted row (keeps pointId/sku etc.). */
export const withStock = (row: StockRow, next: StockRecord | undefined): StockRow =>
  next ? { ...row, ...next } : row;
export const withNeed = (row: NeedRow, next: NeedRecord | undefined): NeedRow =>
  next ? { ...row, ...next } : row;

export function assertExpectedVersion(actual: number, expected: number): void {
  if (actual !== expected) {
    throw new AppError('VERSION_CONFLICT', 'The record changed; refresh and retry', { currentVersion: actual });
  }
}

/** Failure classifier shared by pickup / cancel / resolve. */
export function classifyTaskFailure(
  ctx: Ctx,
  taskId: string,
  isLegal: (task: TaskRow) => boolean,
): () => Promise<never> {
  return async () => {
    const task = await getTask(ctx, taskId);
    if (!task) throw new AppError('NOT_FOUND', 'Task not found');
    if (!isLegal(task)) throw new AppError('INVALID_TRANSITION', `Task is ${task.state}`, { state: task.state });
    throw new AppError('VERSION_CONFLICT', 'The record changed; refresh and retry');
  };
}

export { getMovement };
