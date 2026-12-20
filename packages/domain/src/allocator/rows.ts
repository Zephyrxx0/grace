import type { PerShelterRow } from '@grace/contracts';
import { explainRow, reasonCodesFor, type RowFacts } from '../explain';
import type { NeedOutcome, SkuAllocation } from './sku-plan';

function factsFor(o: NeedOutcome, alloc: SkuAllocation): RowFacts {
  const n = o.need;
  return {
    requested: n.requested,
    delivered: n.delivered,
    committed: n.committed,
    actionable: n.actionable,
    proposed: o.proposed,
    remainingUnmet: Math.max(0, n.actionable - o.proposed),
    urgent: n.urgent,
    groupSize: o.groupSize,
    skuAvailable: alloc.available,
    stockExhausted: alloc.leftover === 0,
    urgentFunded: alloc.urgentProposed > 0,
    unrouted: o.unrouted,
  };
}

export function buildRows(alloc: SkuAllocation): PerShelterRow[] {
  return alloc.outcomes.map((o) => {
    const f = factsFor(o, alloc);
    const reasonCodes = reasonCodesFor(f);
    return {
      shelterId: o.need.shelterId,
      sku: alloc.sku,
      requested: f.requested,
      delivered: f.delivered,
      committed: f.committed,
      actionable: f.actionable,
      proposed: f.proposed,
      remainingUnmet: f.remainingUnmet,
      reasonCodes,
      explanation: explainRow(f, reasonCodes),
    };
  });
}

export function buildWarnings(alloc: SkuAllocation): string[] {
  const warnings = [...alloc.warnings];
  if (alloc.available === 0 && alloc.outcomes.some((o) => o.need.actionable > 0)) {
    warnings.push(`NO_STOCK:${alloc.sku}`);
  }
  for (const o of alloc.outcomes) {
    const unmet = Math.max(0, o.need.actionable - o.proposed);
    if (o.need.urgent && unmet > 0) warnings.push(`URGENT_UNMET:${o.need.shelterId}:${alloc.sku}`);
  }
  return warnings;
}
