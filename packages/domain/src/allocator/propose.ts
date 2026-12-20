import type { AllocationProposal, Bundle, PerShelterRow, SkuMetrics } from '@grace/contracts';
import { assertBundleLimit, splitBundles } from './bundles';
import { buildMetrics } from './metrics';
import { buildRows, buildWarnings } from './rows';
import { allocateSku, type SkuAllocation } from './sku-plan';
import type { AllocationInput, NeedInput } from './types';

function groupBySku(input: AllocationInput): Map<string, NeedInput[]> {
  const groups = new Map<string, NeedInput[]>();
  for (const need of input.needs) {
    if (input.skuFilter !== undefined && need.sku !== input.skuFilter) continue;
    groups.set(need.sku, [...(groups.get(need.sku) ?? []), need]);
  }
  return groups;
}

/** Deterministic urgent-first, then max-min fair share allocation. Pure; no I/O. */
export function proposeAllocation(input: AllocationInput): AllocationProposal {
  const groups = groupBySku(input);
  const skus = [...groups.keys()].sort();
  const allocations: SkuAllocation[] = skus.map((sku) => allocateSku(input, sku, groups.get(sku) ?? []));

  const transfers = allocations.flatMap((a) => a.transfers);
  const bundles: Bundle[] = splitBundles(transfers, input.bundleCapacity);
  assertBundleLimit(bundles);

  const perShelter: PerShelterRow[] = allocations.flatMap(buildRows);
  const metricsBySku: SkuMetrics[] = allocations.map((a) => buildMetrics(a, bundles, input.distances));
  const warnings = [...new Set(allocations.flatMap(buildWarnings))];
  return { policy: 'URGENT_THEN_FAIR', skus, transfers, bundles, perShelter, metricsBySku, warnings };
}
