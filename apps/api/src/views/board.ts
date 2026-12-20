import type { BoardResponse, MovementView, Persona, PlanView } from '@grace/contracts';
import { summarizeSkus } from '@grace/domain';
import type { Campaign, PlanRow } from '../repo/types';
import { buildLookup } from './lookup';
import { toMovementView, toNeedView, toPlanView, toStockView, toTaskView } from './mappers';

const newest = <T>(xs: T[], key: (x: T) => string): T | undefined =>
  [...xs].sort((a, b) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0))[0];

export function latestPlans(c: Campaign): { latestDraft: PlanView | null; latestApproved: PlanView | null } {
  const draft = newest(c.plans.filter((p) => p.status === 'DRAFT'), (p: PlanRow) => `${p.createdAt}|${p.planId}`);
  const approved = newest(
    c.plans.filter((p) => p.status === 'APPROVED'),
    (p: PlanRow) => `${p.approvedAt ?? p.createdAt}|${p.planId}`,
  );
  const rev = c.meta.revision;
  return {
    latestDraft: draft ? toPlanView(draft, rev) : null,
    latestApproved: approved ? toPlanView(approved, rev) : null,
  };
}

export function recentActivity(c: Campaign, personas: readonly Persona[], limit: number): MovementView[] {
  const names = buildLookup(c, personas);
  return [...c.movements]
    .sort((a, b) => (a.occurredAt === b.occurredAt ? (a.movementId < b.movementId ? 1 : -1) : a.occurredAt < b.occurredAt ? 1 : -1))
    .slice(0, limit)
    .map((m) => toMovementView(m, names));
}

export function buildBoard(c: Campaign, personas: readonly Persona[], activityLimit = 50): BoardResponse {
  const names = buildLookup(c, personas);
  const skus = [...new Set([...c.stocks, ...c.needs].map((r) => r.sku))];
  return {
    campaign: {
      id: c.meta.campaignId,
      name: c.meta.name,
      state: c.meta.state,
      revision: c.meta.revision,
      bundleCapacity: c.meta.bundleCapacity,
      asOf: c.meta.updatedAt,
    },
    points: c.points.map((p) => ({
      ...p,
      stock: c.stocks.filter((s) => s.pointId === p.pointId).map(toStockView),
    })),
    shelters: c.shelters.map((s) => ({
      ...s,
      needs: c.needs.filter((n) => n.shelterId === s.shelterId).map(toNeedView),
    })),
    summaryBySku: summarizeSkus(c.stocks, c.needs, skus),
    plans: latestPlans(c),
    tasks: [...c.tasks]
      .sort((a, b) => (a.updatedAt === b.updatedAt ? (a.taskId < b.taskId ? -1 : 1) : a.updatedAt < b.updatedAt ? 1 : -1))
      .map((t) => toTaskView(t, names)),
    activity: recentActivity(c, personas, activityLimit),
  };
}
