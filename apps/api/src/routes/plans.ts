import { approvePlanRequest, generatePlanRequest } from '@grace/contracts';
import { ok } from '../http';
import { parseBody } from '../parse';
import { requireRole } from '../repo/authz';
import { fixtureLookup } from '../views/lookup';
import { toTaskView } from '../views/mappers';
import { requireActor, route } from './types';

const isBlank = (raw: string | undefined) => raw === undefined || raw.trim() === '';

export const planRoutes = [
  route('POST', '/v1/plans', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, 'COORDINATOR');
    const input = isBlank(ctx.req.rawBody) ? {} : parseBody(ctx.req.rawBody, generatePlanRequest);
    const plan = await ctx.deps.repo.createPlan(actor, input);
    return ok(plan, { revision: plan.inputRevision, asOf: ctx.deps.now() }, 201);
  }),
  route('POST', '/v1/plans/:planId/approve', async (ctx) => {
    const actor = requireActor(ctx);
    requireRole(actor, 'COORDINATOR');
    const input = parseBody(ctx.req.rawBody, approvePlanRequest);
    const res = await ctx.deps.repo.approvePlan(actor, ctx.params.planId as string, input);
    const names = fixtureLookup();
    const tasks = res.tasks.map((t) => toTaskView(t, names));
    const data = { plan: res.plan, taskIds: tasks.map((t) => t.taskId), tasks, revision: res.revision, summary: res.summary };
    return ok(data, { revision: res.revision, asOf: ctx.deps.now() });
  }),
];
