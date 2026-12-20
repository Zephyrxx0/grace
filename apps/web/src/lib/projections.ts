/** Client-side estimates. Mirrors the domain formulas; the server result is authoritative. */
export type NeedCounters = { requested: number; delivered: number; committed: number };

const actionable = (requested: number, delivered: number, committed: number) =>
  Math.max(0, requested - delivered - committed);

export type NeedEditProjection = { currentActionable: number; projectedActionable: number; overCommitted: boolean };

export function projectNeedEdit(need: NeedCounters, newRequested: number): NeedEditProjection {
  return {
    currentActionable: actionable(need.requested, need.delivered, need.committed),
    projectedActionable: actionable(newRequested, need.delivered, need.committed),
    overCommitted: newRequested < need.delivered + need.committed,
  };
}

export type ReceiptProjection = {
  delivered: number;
  unresolvedAfter: number;
  stillExpected: number;
  committedReleased: number;
  projectedActionable: number;
  currentActionable: number;
};

export function projectReceipt(
  task: { quantity: number; receivedQty: number },
  need: NeedCounters,
  entered: number,
  remainingExpected: boolean,
): ReceiptProjection | null {
  const outstanding = task.quantity - task.receivedQty;
  if (!Number.isInteger(entered) || entered < 0 || entered > outstanding) return null;
  const rest = outstanding - entered;
  const committedReleased = remainingExpected ? entered : outstanding;
  const committedAfter = Math.max(0, need.committed - committedReleased);
  return {
    delivered: entered,
    unresolvedAfter: remainingExpected ? 0 : rest,
    stillExpected: remainingExpected ? rest : 0,
    committedReleased,
    projectedActionable: actionable(need.requested, need.delivered + entered, committedAfter),
    currentActionable: actionable(need.requested, need.delivered, need.committed),
  };
}
