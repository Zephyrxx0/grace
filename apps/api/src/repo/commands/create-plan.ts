import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { SKUS, type GeneratePlanInput, type PlanView } from '@grace/contracts';
import { proposeAllocation, type AllocationInput } from '@grace/domain';
import { AppError } from '../../errors';
import { toPlanView } from '../../views/mappers';
import { requireRole } from '../authz';
import { laneDistancesFor } from './lane-distances';
import { notExists } from '../expr';
import { planItem } from '../items';
import { loadCampaign } from '../read';
import type { Actor, Campaign, PlanRow } from '../types';
import type { Ctx } from './shared';

export function toAllocationInput(c: Campaign, sku: string | undefined): AllocationInput {
  return {
    ...(sku ? { skuFilter: sku } : {}),
    bundleCapacity: c.meta.bundleCapacity,
    points: c.points.map((p) => ({ id: p.pointId, order: p.order })),
    shelters: c.shelters.map((s) => ({ id: s.shelterId, order: s.order })),
    distances: c.meta.distances,
    stocks: c.stocks.map((s) => ({ pointId: s.pointId, sku: s.sku, available: s.available })),
    needs: c.needs.map((n) => ({
      shelterId: n.shelterId, sku: n.sku, requested: n.requested,
      delivered: n.delivered, committed: n.committed, urgent: n.urgent,
    })),
  };
}

/** Generate and persist a DRAFT plan. Writes no stock/need rows and does not bump the revision. */
export async function createPlan(ctx: Ctx, actor: Actor, input: GeneratePlanInput): Promise<PlanView> {
  requireRole(actor, 'COORDINATOR');
  if (input.sku !== undefined && !(SKUS as readonly string[]).includes(input.sku)) {
    throw new AppError('INVALID_INPUT', 'Unknown SKU');
  }
  const snapshot = await loadCampaign(ctx);
  const proposal = proposeAllocation(toAllocationInput(snapshot, input.sku));
  const plan: PlanRow = {
    planId: `plan-${ctx.newId()}`,
    status: 'DRAFT',
    inputRevision: snapshot.meta.revision,
    scope: input.sku ? { sku: input.sku } : {},
    ...proposal,
    laneDistances: laneDistancesFor(proposal.transfers, snapshot.meta.distances),
    createdAt: ctx.now(),
    createdBy: actor.sub,
    version: 1,
  };
  await ctx.doc.send(
    new PutCommand({ TableName: ctx.table, Item: planItem(plan), ConditionExpression: notExists.expr }),
  );
  return toPlanView(plan, snapshot.meta.revision);
}
