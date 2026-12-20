import type { TaskVersionInput } from '@grace/contracts';
import { PERSONAS } from '@grace/contracts';
import { applyClaim } from '@grace/domain';
import { AppError } from '../../errors';
import { requireRole, toActorRef } from '../authz';
import { allOf, diffFields, updateOp, versionIs } from '../expr';
import { sk } from '../keys';
import { getTask, requireMeta } from '../read';
import { commit, withRetry } from '../tx';
import type { Actor } from '../types';
import { assertExpectedVersion, type Ctx } from './shared';

function classifyClaimFailure(ctx: Ctx, taskId: string) {
  return async (): Promise<never> => {
    const task = await getTask(ctx, taskId);
    if (!task) throw new AppError('NOT_FOUND', 'Task not found');
    if (task.state === 'CANCELLED') throw new AppError('INVALID_TRANSITION', 'Task was cancelled');
    if (task.state === 'OPEN') throw new AppError('VERSION_CONFLICT', 'The task changed; refresh and retry');
    const claimedByName = PERSONAS.find((p) => p.personaId === task.claimedBy)?.displayName;
    throw new AppError('TASK_ALREADY_CLAIMED', 'Task is already claimed', { state: task.state, claimedByName });
  };
}

export function claimTask(ctx: Ctx, actor: Actor, taskId: string, input: TaskVersionInput) {
  requireRole(actor, 'VOLUNTEER');
  return withRetry(async () => {
    const [task, meta] = await Promise.all([getTask(ctx, taskId), requireMeta(ctx)]);
    if (!task) throw new AppError('NOT_FOUND', 'Task not found');
    const classify = classifyClaimFailure(ctx, taskId);
    if (task.state !== 'OPEN') return classify();
    const { task: claimed } = applyClaim(task, toActorRef(actor), ctx.now());
    assertExpectedVersion(task.version, input.expectedVersion);
    return commit(ctx, {
      single: true,
      items: [
        updateOp(ctx, {
          sk: sk.task(taskId),
          set: diffFields(task, claimed),
          cond: allOf(versionIs(task.version), { expr: '#st = :open', names: { '#st': 'state' }, values: { ':open': 'OPEN' } }),
        }),
      ],
      result: { task: claimed, revision: meta.revision },
      classify,
    });
  });
}
