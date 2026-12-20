import type { ApprovePlanInput } from '@grace/contracts';
import { AppError } from '../../errors';
import { toPlanView } from '../../views/mappers';
import { requireRole } from '../authz';
import { allOf, updateOp, versionIs } from '../expr';
import { sk } from '../keys';
import { metaBumpOp } from '../meta-bump';
import { getMeta, getPlan, loadCampaign } from '../read';
import { commit, withRetry } from '../tx';
import type { Actor, PlanRow } from '../types';
import { aggregateDeltas, assertPlanFresh, assertPlanSize, resolveRows } from './approve-checks';
import { buildTask, needItems, stockItems, taskAndMovementItems } from './approve-items';
import type { Ctx } from './shared';

function planUpdate(ctx: Ctx, actor: Actor, plan: PlanRow, now: string) {
  return updateOp(ctx, {
    sk: sk.plan(plan.planId),
    set: { status: 'APPROVED', approvedAt: now, approvedBy: actor.sub, version: plan.version + 1 },
    cond: allOf(versionIs(plan.version), {
      expr: '#ps = :draft AND inputRevision = :ir',
      names: { '#ps': 'status' },
      values: { ':draft': 'DRAFT', ':ir': plan.inputRevision },
    }),
  });
}

function classifyApproveFailure(ctx: Ctx, planId: string, expected: number) {
  return async (): Promise<never> => {
    const [meta, plan] = await Promise.all([getMeta(ctx), getPlan(ctx, planId)]);
    if (!plan) throw new AppError('NOT_FOUND', 'Plan not found');
    if (plan.status === 'APPROVED') throw new AppError('INVALID_TRANSITION', 'Plan is already approved');
    const current = meta?.revision ?? 0;
    if (plan.inputRevision !== current || expected !== current) {
      throw new AppError('STALE_PLAN', 'Planning inputs changed. Generate a new proposal.', { currentRevision: current });
    }
    throw new AppError('INSUFFICIENT_STOCK', 'Stock or need balances changed');
  };
}

export function approvePlan(ctx: Ctx, actor: Actor, planId: string, input: ApprovePlanInput) {
  requireRole(actor, 'COORDINATOR');
  return withRetry(async () => {
    const snapshot = await loadCampaign(ctx);
    const plan = snapshot.plans.find((p) => p.planId === planId);
    if (!plan) throw new AppError('NOT_FOUND', 'Plan not found');
    assertPlanFresh(plan, snapshot, input.expectedRevision);
    const deltas = aggregateDeltas(plan.bundles);
    assertPlanSize(plan, deltas);
    const { stocks, needs } = resolveRows(snapshot, deltas);

    const now = ctx.now();
    const tasks = plan.bundles.map((b) => buildTask(plan, b, now));
    const { items: taskItems, movements } = taskAndMovementItems(ctx, actor, plan, tasks);
    const approved: PlanRow = { ...plan, status: 'APPROVED', approvedAt: now, approvedBy: actor.sub, version: plan.version + 1 };
    const revision = snapshot.meta.revision + 1;
    return commit(ctx, {
      items: [
        metaBumpOp(ctx, now, snapshot.meta.revision),
        planUpdate(ctx, actor, plan, now),
        ...stockItems(ctx, stocks, deltas, now),
        ...needItems(ctx, needs, deltas, now),
        ...taskItems,
      ],
      result: {
        plan: toPlanView(approved, revision), tasks, movements, revision,
        summary: { tasksCreated: tasks.length, stockUpdates: stocks.size, needUpdates: needs.size },
      },
      classify: classifyApproveFailure(ctx, planId, input.expectedRevision),
    });
  });
}
