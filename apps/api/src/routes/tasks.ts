import {
  cancelTaskRequest, receiveTaskRequest, resolveTaskRequest, taskVersionRequest,
} from '@grace/contracts';
import { ok, type HttpResponse } from '../http';
import { parseBody } from '../parse';
import { requireRole } from '../repo/authz';
import type { NeedRow, StockRow, TaskRow } from '../repo/types';
import { fixtureLookup } from '../views/lookup';
import { toNeedView, toStockRowView, toTaskView } from '../views/mappers';
import { requireActor, route, type RouteContext } from './types';

type Result = { task: TaskRow; revision: number; stock?: StockRow; need?: NeedRow };

/** Shape a command result into the documented response data; omits parts the command doesn't return. */
function respond(ctx: RouteContext, res: Result): HttpResponse {
  const data = {
    task: toTaskView(res.task, fixtureLookup()),
    ...(res.stock ? { stock: toStockRowView(res.stock) } : {}),
    ...(res.need ? { need: toNeedView(res.need) } : {}),
    revision: res.revision,
  };
  return ok(data, { revision: res.revision, asOf: ctx.deps.now() });
}

const taskIdOf = (ctx: RouteContext) => ctx.params.taskId as string;

export const taskRoutes = [
  route('POST', '/v1/tasks/:taskId/claim', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, 'VOLUNTEER');
    const input = parseBody(ctx.req.rawBody, taskVersionRequest);
    const res = await ctx.deps.repo.claimTask(actor, taskIdOf(ctx), input);
    return respond(ctx, res);
  }),
  route('POST', '/v1/tasks/:taskId/pickup', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, 'VOLUNTEER');
    const input = parseBody(ctx.req.rawBody, taskVersionRequest);
    return respond(ctx, await ctx.deps.repo.pickupTask(actor, taskIdOf(ctx), input));
  }),
  route('POST', '/v1/tasks/:taskId/receive', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, 'SHELTER', 'COORDINATOR');
    const input = parseBody(ctx.req.rawBody, receiveTaskRequest);
    return respond(ctx, await ctx.deps.repo.receiveTask(actor, taskIdOf(ctx), input));
  }),
  route('POST', '/v1/tasks/:taskId/cancel', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, 'COORDINATOR');
    const input = parseBody(ctx.req.rawBody, cancelTaskRequest);
    return respond(ctx, await ctx.deps.repo.cancelTask(actor, taskIdOf(ctx), input));
  }),
  route('POST', '/v1/tasks/:taskId/resolve', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, 'COORDINATOR');
    const input = parseBody(ctx.req.rawBody, resolveTaskRequest);
    return respond(ctx, await ctx.deps.repo.resolveTask(actor, taskIdOf(ctx), input));
  }),
];
