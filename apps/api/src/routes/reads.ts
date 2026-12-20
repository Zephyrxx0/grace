import { PERSONAS } from '@grace/contracts';
import { AppError } from '../errors';
import { ok } from '../http';
import { requireRole } from '../repo/authz';
import { buildActivity, buildBoard, buildShelter, buildVolunteerTasks } from '../views';
import { requireActor, route, type RouteContext } from './types';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function parseLimit(raw: string | undefined): number {
  const limit = raw === undefined ? DEFAULT_LIMIT : Number(raw);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new AppError('INVALID_INPUT', `limit must be an integer between 1 and ${MAX_LIMIT}`);
  }
  return limit;
}

async function snapshotOf(ctx: RouteContext) {
  const snapshot = await ctx.deps.repo.loadCampaign();
  return { snapshot, meta: { revision: snapshot.meta.revision, asOf: ctx.deps.now() } };
}

export const readRoutes = [
  route('GET', '/v1/board', async (ctx) => {
    requireRole(requireActor(ctx), 'COORDINATOR');
    const { snapshot, meta } = await snapshotOf(ctx);
    return ok(buildBoard(snapshot, PERSONAS, DEFAULT_LIMIT), meta);
  }),
  route('GET', '/v1/shelter', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, 'SHELTER');
    if (!actor.shelterId) throw new AppError('FORBIDDEN', 'No shelter assigned');
    const { snapshot, meta } = await snapshotOf(ctx);
    return ok(buildShelter(snapshot, PERSONAS, actor.shelterId), meta);
  }),
  route('GET', '/v1/volunteer/tasks', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, 'VOLUNTEER');
    const { snapshot, meta } = await snapshotOf(ctx);
    return ok(buildVolunteerTasks(snapshot, PERSONAS, actor.sub), meta);
  }),
  route('GET', '/v1/activity', async (ctx) => {
    requireRole(requireActor(ctx), 'COORDINATOR');
    const limit = parseLimit(ctx.query.limit);
    const { snapshot, meta } = await snapshotOf(ctx);
    return ok({ movements: buildActivity(snapshot, PERSONAS, limit) }, meta);
  }),
];
