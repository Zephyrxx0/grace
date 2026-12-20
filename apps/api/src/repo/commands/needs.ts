import { SKUS, needIdOf, type CreateNeedInput, type PatchNeedInput } from '@grace/contracts';
import { actionable } from '@grace/domain';
import { AppError } from '../../errors';
import { toNeedView } from '../../views/mappers';
import { requireOwnShelter, requireRole } from '../authz';
import { diffFields, putOp, updateOp, versionIs } from '../expr';
import { needItem } from '../items';
import { parseNeedId, sk } from '../keys';
import { metaBumpOp } from '../meta-bump';
import { getNeed, getShelter, requireMeta } from '../read';
import { commit, withRetry } from '../tx';
import type { Actor, NeedRow } from '../types';
import type { Ctx } from './shared';

function resolveShelterId(ctx: Ctx, actor: Actor, input: CreateNeedInput): string {
  if (actor.role === 'SHELTER') {
    if (input.shelterId && input.shelterId !== actor.shelterId) {
      throw new AppError('FORBIDDEN', 'You can only create needs for your own shelter');
    }
    return actor.shelterId ?? '';
  }
  if (!input.shelterId) throw new AppError('INVALID_INPUT', 'shelterId is required');
  return input.shelterId;
}

export function createNeed(ctx: Ctx, actor: Actor, input: CreateNeedInput) {
  requireRole(actor, 'COORDINATOR', 'SHELTER');
  const shelterId = resolveShelterId(ctx, actor, input);
  if (!(SKUS as readonly string[]).includes(input.sku)) throw new AppError('INVALID_INPUT', 'Unknown SKU');
  return withRetry(async () => {
    if (!(await getShelter(ctx, shelterId))) throw new AppError('NOT_FOUND', 'Shelter not found');
    const meta = await requireMeta(ctx);
    const now = ctx.now();
    const need: NeedRow = {
      needId: needIdOf(shelterId, input.sku), shelterId, sku: input.sku, requested: input.requested,
      delivered: 0, committed: 0, urgent: input.urgent ?? false, version: 1, updatedAt: now, createdAt: now,
    };
    return commit(ctx, {
      items: [putOp(ctx, needItem(need)), metaBumpOp(ctx, now)],
      result: { need: toNeedView(need), actionable: actionable(need), overCommitted: false, revision: meta.revision + 1 },
      classify: async () => {
        throw new AppError('INVALID_TRANSITION', 'Need already exists; use PATCH');
      },
    });
  });
}

export function patchNeed(ctx: Ctx, actor: Actor, needId: string, input: PatchNeedInput) {
  requireRole(actor, 'COORDINATOR', 'SHELTER');
  const parsed = parseNeedId(needId);
  if (actor.role === 'SHELTER' && parsed?.shelterId !== actor.shelterId) requireOwnShelter(actor, parsed?.shelterId ?? '');
  return withRetry(async () => {
    const [need, meta] = await Promise.all([getNeed(ctx, needId), requireMeta(ctx)]);
    if (!need) throw new AppError('NOT_FOUND', 'Need not found');
    if (need.version !== input.expectedVersion) {
      throw new AppError('VERSION_CONFLICT', 'The need changed; refresh and retry', { currentVersion: need.version });
    }
    const now = ctx.now();
    const next: NeedRow = {
      ...need,
      requested: input.requested ?? need.requested,
      urgent: input.urgent ?? need.urgent,
      version: need.version + 1,
      updatedAt: now,
    };
    return commit(ctx, {
      items: [
        updateOp(ctx, { sk: sk.need(need.shelterId, need.sku), set: diffFields(need, next), cond: versionIs(need.version) }),
        metaBumpOp(ctx, now),
      ],
      result: {
        need: toNeedView(next),
        actionable: actionable(next),
        overCommitted: next.requested < next.delivered + next.committed,
        revision: meta.revision + 1,
        impact: {
          previousActionable: actionable(need),
          newActionable: actionable(next),
          lockedCommitted: next.committed,
          note: 'In-transit/reserved stock is unchanged.',
        },
      },
      classify: async () => {
        throw new AppError('VERSION_CONFLICT', 'The need changed; refresh and retry');
      },
    });
  });
}
