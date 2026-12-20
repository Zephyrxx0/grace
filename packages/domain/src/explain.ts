import type { ReasonCode } from '@grace/contracts';

/** Numbers and flags describing one need's outcome. Everything here is computed, never hardcoded. */
export type RowFacts = {
  requested: number;
  delivered: number;
  committed: number;
  actionable: number;
  proposed: number;
  remainingUnmet: number;
  urgent: boolean;
  /** Eligible needs competing in the same urgent/standard group. */
  groupSize: number;
  skuAvailable: number;
  /** True when no allocatable stock was left after sourcing. */
  stockExhausted: boolean;
  /** True when urgent needs of this SKU received stock. */
  urgentFunded: boolean;
  unrouted: number;
};

const isOverCommitted = (f: RowFacts) => f.requested < f.delivered + f.committed;

function excludedReasons(f: RowFacts): ReasonCode[] {
  return [isOverCommitted(f) ? 'OVER_COMMITTED' : 'NO_ACTIONABLE_NEED'];
}

function eligibleReasons(f: RowFacts): ReasonCode[] {
  const codes: ReasonCode[] = [];
  const urgentServed = f.urgent && f.proposed > 0;
  const urgentPriority = !f.urgent && f.urgentFunded && f.remainingUnmet > 0;
  if (urgentServed || urgentPriority) codes.push('URGENT_FIRST');
  if (f.proposed > 0 && f.groupSize > 1) codes.push('FAIR_SHARE');
  if (f.skuAvailable === 0) codes.push('NO_STOCK');
  if (f.remainingUnmet > 0 && f.stockExhausted) codes.push('LIMITED_STOCK');
  if (f.urgent && f.remainingUnmet > 0) codes.push('URGENT_UNMET');
  if (f.unrouted > 0) codes.push('NO_ROUTE');
  return codes;
}

export function reasonCodesFor(f: RowFacts): ReasonCode[] {
  const codes = f.actionable === 0 ? excludedReasons(f) : eligibleReasons(f);
  if (f.committed > 0) codes.push('LOCKED_IN_TRANSIT');
  return codes;
}

const CLAUSES: Partial<Record<ReasonCode, string>> = {
  NO_STOCK: 'No available stock for this SKU.',
  LIMITED_STOCK: 'Available stock ran out.',
  URGENT_FIRST: 'Urgent needs were funded first.',
  URGENT_UNMET: 'Urgent needs were funded first.',
  NO_ROUTE: 'No delivery route was available for part of this need.',
};

function causeClauses(codes: readonly ReasonCode[]): string[] {
  const clauses = codes.map((c) => CLAUSES[c]).filter((c): c is string => c !== undefined);
  return [...new Set(clauses)];
}

export function explainRow(f: RowFacts, codes: readonly ReasonCode[]): string {
  if (f.requested === 0 && !isOverCommitted(f)) {
    return 'Requested 0 — confirmed no current need for this SKU.';
  }
  if (isOverCommitted(f)) {
    return (
      `Requested ${f.requested} is below delivered ${f.delivered} + committed ${f.committed}. ` +
      'No new allocation; coordinator review needed.'
    );
  }
  if (f.actionable === 0) {
    return `Requested ${f.requested} is already covered by delivered ${f.delivered} + committed ${f.committed}.`;
  }
  const head =
    `You requested ${f.requested}. ${f.delivered} delivered and ${f.committed} committed; ` +
    `${f.proposed} proposed; ${f.remainingUnmet} remains unmet.`;
  return [head, ...causeClauses(codes)].join(' ');
}
