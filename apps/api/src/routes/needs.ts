import { SKUS, createNeedRequest, patchNeedRequest } from '@grace/contracts';
import { AppError } from '../errors';
import { ok } from '../http';
import { parseBody } from '../parse';
import { requireOwnShelter, requireRole } from '../repo/authz';
import { parseNeedId } from '../repo/keys';
import { requireActor, route } from './types';

const SHELTER_OR_COORDINATOR = ['COORDINATOR', 'SHELTER'] as const;

function parseNeedParam(needId: string | undefined) {
  const parsed = parseNeedId(needId ?? '');
  if (!parsed || !(SKUS as readonly string[]).includes(parsed.sku)) {
    throw new AppError('INVALID_INPUT', 'needId must look like <shelterId>__<sku>');
  }
  return parsed;
}

export const needRoutes = [
  route('POST', '/v1/needs', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, ...SHELTER_OR_COORDINATOR);
    const input = parseBody(ctx.req.rawBody, createNeedRequest);
    if (actor.role === 'SHELTER' && input.shelterId !== undefined) requireOwnShelter(actor, input.shelterId);
    const shelterId = actor.role === 'SHELTER' ? actor.shelterId : input.shelterId;
    if (!shelterId) throw new AppError('INVALID_INPUT', 'shelterId is required');
    const res = await ctx.deps.repo.createNeed(actor, { ...input, shelterId, urgent: input.urgent ?? false });
    return ok(res, { revision: res.revision, asOf: ctx.deps.now() }, 201);
  }),
  route('PATCH', '/v1/needs/:needId', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, ...SHELTER_OR_COORDINATOR);
    const input = parseBody(ctx.req.rawBody, patchNeedRequest);
    const { shelterId } = parseNeedParam(ctx.params.needId);
    requireOwnShelter(actor, shelterId);
    const res = await ctx.deps.repo.patchNeed(actor, ctx.params.needId as string, input);
    return ok(res, { revision: res.revision, asOf: ctx.deps.now() });
  }),
];
