import type { BoardResponse, ShelterResponse } from '@grace/contracts';

/** Identities of rows whose content differs between two successful reads. */
export type BoardChanges = {
  stock: Set<string>;
  needs: Set<string>;
  tasks: Set<string>;
  activity: Set<string>;
  revisionChanged: boolean;
  revision: number;
};

export const NO_CHANGES: BoardChanges = {
  stock: new Set(), needs: new Set(), tasks: new Set(), activity: new Set(), revisionChanged: false, revision: 0,
};

/** Ids whose serialized signature differs from, or is missing in, the previous snapshot. */
function changedKeys<T>(prev: T[], next: T[], keyOf: (x: T) => string, signature: (x: T) => unknown): Set<string> {
  const before = new Map(prev.map((x) => [keyOf(x), JSON.stringify(signature(x))]));
  const changed = new Set<string>();
  for (const x of next) {
    if (before.get(keyOf(x)) !== JSON.stringify(signature(x))) changed.add(keyOf(x));
  }
  return changed;
}

const stockRows = (b: BoardResponse) => b.points.flatMap((p) => p.stock.map((s) => ({ pointId: p.pointId, ...s })));
const needRows = (b: BoardResponse) => b.shelters.flatMap((s) => s.needs);

/**
 * Compare two board reads by content, not by revision alone: a same-revision change (for example a
 * claim, which does not bump the revision) is still reported.
 */
export function diffBoard(prev: BoardResponse, next: BoardResponse): BoardChanges {
  const { revision } = next.campaign;
  return {
    stock: changedKeys(stockRows(prev), stockRows(next), (s) => `${s.pointId}:${s.sku}`, (s) => [s.available, s.reserved, s.inTransit, s.delivered, s.lost, s.receivedTotal, s.version]),
    needs: changedKeys(needRows(prev), needRows(next), (n) => n.needId, (n) => [n.requested, n.delivered, n.committed, n.urgent, n.version]),
    tasks: changedKeys(prev.tasks, next.tasks, (t) => t.taskId, (t) => [t.state, t.version, t.receivedQty, t.unresolvedQty, t.claimedBy]),
    activity: changedKeys(prev.activity, next.activity, (m) => m.movementId, () => 1),
    revisionChanged: revision !== prev.campaign.revision,
    revision,
  };
}

export const hasRowChanges = (c: BoardChanges) =>
  c.stock.size + c.needs.size + c.tasks.size + c.activity.size > 0;

export const hasAnyChange = (c: BoardChanges) => hasRowChanges(c) || c.revisionChanged;

/** Shelter reads carry their own needs/tasks and a revision; compare only what they contain. */
export function diffShelter(prev: ShelterResponse, next: ShelterResponse) {
  const needs = changedKeys(prev.needs, next.needs, (n) => n.needId, (n) => [n.requested, n.delivered, n.committed, n.urgent, n.version]);
  const tasks = changedKeys(prev.tasks, next.tasks, (t) => t.taskId, (t) => [t.state, t.version, t.receivedQty, t.unresolvedQty]);
  return { needs, tasks, revisionChanged: next.revision !== prev.revision, revision: next.revision };
}
