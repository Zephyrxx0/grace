import type { MovementView, NeedView, PlanView, StockRowView, StockView, TaskView } from '@grace/contracts';
import { actionable, isOverCommitted } from '@grace/domain';
import type { MovementRow, NeedRow, PlanRow, StockRow, TaskRow } from '../repo/types';
import type { Lookup } from './lookup';

export const toStockView = (s: StockRow): StockView => ({
  sku: s.sku,
  available: s.available,
  reserved: s.reserved,
  inTransit: s.inTransit,
  delivered: s.delivered,
  lost: s.lost,
  receivedTotal: s.receivedTotal,
  version: s.version,
});

export const toNeedView = (n: NeedRow): NeedView => ({
  needId: n.needId,
  shelterId: n.shelterId,
  sku: n.sku,
  requested: n.requested,
  delivered: n.delivered,
  committed: n.committed,
  actionable: actionable(n),
  urgent: n.urgent,
  overCommitted: isOverCommitted(n),
  version: n.version,
  updatedAt: n.updatedAt,
});

export const toTaskView = (t: TaskRow, names: Lookup): TaskView => ({
  ...t,
  pointName: names.pointName(t.pointId),
  shelterName: names.shelterName(t.shelterId),
  ...(t.claimedBy ? { claimedByName: names.personaName(t.claimedBy) } : {}),
});

export const toMovementView = (m: MovementRow, names: Lookup): MovementView => ({
  ...m,
  pointName: names.pointName(m.pointId),
  ...(m.shelterId ? { shelterName: names.shelterName(m.shelterId) } : {}),
  actorName: names.personaName(m.actorId) ?? m.actorId,
});

/** Plans stored before lane distances existed have no `laneDistances`; read them as having none. */
export const toPlanView = (p: PlanRow, revision: number): PlanView => ({
  ...p,
  laneDistances: p.laneDistances ?? [],
  effectiveStatus: p.status === 'APPROVED' ? 'APPROVED' : p.inputRevision === revision ? 'DRAFT' : 'STALE',
});

export const toStockRowView = (s: StockRow): StockRowView => ({ ...toStockView(s), pointId: s.pointId });
