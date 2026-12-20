import { DomainError } from '../errors';
import { zeroDelta } from './stock';
import type { ActorRef, Effect, TaskRecord } from './types';

export function assertCanClaim(task: TaskRecord): void {
  if (task.state === 'OPEN') return;
  if (task.state === 'CANCELLED') {
    throw new DomainError('INVALID_TRANSITION', 'Task is cancelled');
  }
  throw new DomainError('TASK_ALREADY_CLAIMED', 'Task already claimed');
}

export function applyClaim(task: TaskRecord, actor: ActorRef, now: string): Effect {
  if (actor.role !== 'VOLUNTEER') {
    throw new DomainError('FORBIDDEN', 'Only volunteers can claim tasks');
  }
  assertCanClaim(task);
  return {
    task: {
      ...task,
      state: 'CLAIMED',
      claimedBy: actor.sub,
      claimedAt: now,
      version: task.version + 1,
      updatedAt: now,
    },
    stockDelta: zeroDelta(),
    needDelta: { delivered: 0, committed: 0 },
  };
}
