# Grace — Allocation Engine (MVP)

[← README](README.md) · v2.0 MVP

## 1. Purpose and boundaries

Replace the CP-SAT/multi-strategy design with one small, deterministic TypeScript function:

```ts
proposeAllocation(input: AllocationInput): AllocationProposal
```

- Pure function in `packages/domain`: no AWS, clock, randomness, network, or AI.
- Synchronous, runs inside the API Lambda in milliseconds on the fixture.
- Read-only: it never writes stock/needs and never approves anything.
- One policy only: **urgent first, then max-min fair share; nearest collection point supplies**.
- Deterministic: same input → same proposal (stable ordering and tie-breaks).
- Hard constraints before fairness: never allocate more than `available` stock or more than a need's `actionable` quantity.

## 2. Inputs

```ts
type AllocationInput = {
  skuFilter?: string;              // absent = all SKUs, each solved independently
  bundleCapacity: number;          // fixture: 60
  points: { id: string; order: number }[];
  shelters: { id: string; order: number }[];
  distances: Record<string, Record<string, number>>; // pointId -> shelterId -> km
  stocks: { pointId: string; sku: string; available: number }[]; // reserved/inTransit excluded
  needs: {
    shelterId: string; sku: string;
    requested: number;
    delivered: number;             // confirmed received
    committed: number;             // approved/reserved + reliably expected in transit
    urgent: boolean;
  }[];
};
```

Inputs are built from the strong-read snapshot used for plan generation. Only `stock.available` is allocatable; `reserved`/`inTransit` are invisible to the allocator.

## 3. Algorithm

For each SKU independently (order of SKUs never affects results):

1. **Actionable need:** `actionable = max(0, requested - delivered - committed)`. Needs with `actionable = 0` or `requested = 0` are excluded from allocation and listed with reason `NO_ACTIONABLE_NEED` (or `OVER_COMMITTED` when `requested < delivered + committed`).
2. **Total stock:** `S = sum(available)` across all points for this SKU.
3. **Group order:** allocate to urgent needs first, then standard needs. Within each group:
   - Compare needs by the exact ratio `(delivered + committed + allocatedSoFar) / requested` using integer cross-multiplication (never floats).
   - Repeatedly assign one unit to the need with the **lowest coverage ratio** among needs in the group that still have `allocatedSoFar < actionable`, until the group's needs are filled or no stock remains.
   - Integer units only. Ties in ratio are broken by `(shelter.order, shelter.id)` ascending. A need's allocation can never exceed its `actionable` quantity or make total allocated exceed `S`.
   - Equivalent to max-min fair share (water-filling): scarce stock raises the least-covered shelters together. The straightforward unit loop is acceptable because validators cap quantities (`receiveStock` ≤ 10,000; `requested` ≤ 10,000) and fixture stock is tiny; tests pin the caps and the fixture.
   - **Coverage metric (permille), used in metrics/explanations:** `floor(1000 * min(base, requested) / requested)` where `base = delivered + committed` (`minCoveragePermille`) or `base = delivered + committed + proposed` (`proposedMinCoveragePermille`), and `null` when `requested = 0`. The ratio used for allocation ordering is `(delivered + committed + allocatedSoFar) / requested`, not the floored permille.
4. **Leftover:** any stock not absorbed by urgent needs flows to the standard group; any stock remaining after all actionable needs are satisfied stays unallocated.
5. **Source assignment:** **allocation order is** the urgent group sorted by `(shelter.order, shelter.id)`, then the standard group sorted by `(shelter.order, shelter.id)`. For each need in that order, sort collection points that still have available stock by `(distanceKm ascending, pointId ascending)` and take the nearest stock first until the need's allocation is filled. Stock is consumed at the point level across needs; if any pair `(point, shelter)` has no distance, skip that point for that shelter and record warning `NO_ROUTE:<pointId>:<shelterId>` (never invent 0 km). If a need cannot be fully sourced, reduce its `proposed` by the unsourced amount and add reason `NO_ROUTE` (and warning `NO_ROUTE:<sku>:<shelterId>`); transfers only ever sum to `proposed`.
   - `source = "FIXTURE"`; distances are fixture values, not routed road distances.
6. **Split into bundles:** for each `(point, shelter, sku)` quantity `q`, split greedily into chunks of `bundleCapacity`: full chunks of 60, then the remainder (e.g., 100 → 60 + 40; 40 → 40; 120 → 60 + 60). Each chunk is one proposed pickup task with `quantity = chunk`.
   - Total bundles across all SKUs in the plan ≤ 20 (`MAX_BUNDLES`). If exceeded, return `PLAN_TOO_LARGE` and write nothing.
7. **Metrics and explanation:** compute from the final allocation (see §5–§6). No wall-clock timing, random seed, or model/provider in the output.

### Why this is enough for the track

- Produces the fair 40/40/40 split for 120 vs three 100-unit standard needs.
- Serves an urgent far shelter before a nearer standard one.
- Uses nearest stock for each shelter, showing estimated km trade-offs.
- Is small enough to fully unit-test and explain from the actual numbers.

No strategy selector, no CP-SAT, no tiers P1–P4, no consideration of releases/reconsideration, no simulation mode.

## 4. Fixture worked example (blankets)

Input: available north 80, south 40 (120 total); standard needs A=100, B=100, C=100; delivered=committed=0; urgent all false; distances above.

- Coverage: A/B/C allocation ratios remain equal as units are assigned; at 120 units each reaches 40/100 = 40%. Actionable is 100 each so none is filled. Result: A 40, B 40, C 40; remaining unmet 60 each (180 total); minimum coverage 40%.
- Source assignment:
  - A allocation 40: nearest north 2 km (vs south 4) → north 40 (north available 80→40).
  - B allocation 40: nearest south 3 km (vs north 5) → south 40 (south available 40→0).
  - C allocation 40: north only (south 0) → north 40 (north 40→0).
- Bundles: each 40 ≤ 60 → three bundles: `north→A 40`, `south→B 40`, `north→C 40`. Estimated one-way km = distance × trips per bundle: 2 + 3 + 9 = 14 km. Always report computed values; do not hardcode fixture text.

Jackets fixture: north 18, south 12 (30 total); A standard 20, B standard 15 (C no jacket need).
- Fair share: A 15, B 15 (A's ratio 15/20 = 75%, B's 15/15 = 100%; B filled first at 15, then remaining 15 to A → both allocations as stated). Actionable remaining: A 5, B 0.
- Sources: A 15 nearest north 2 takes north 15 → north 3 left; B 15 nearest south 3 takes 12 then north 5? No: north has 3 left, so B takes south 12 + north 3 → north 0 left (B receives 15 total). Bundles: north→A 15, south→B 12, north→B 3 (3 bundles), km = 2 + 3 + 5 = 10. Total plan bundles = 6, total km = 24.

Urgent example: if C is urgent with 100 requested (actionable 100), C is funded first; with 120 total stock C gets 100 and the remaining 20 is fair-shared between standard A and B (10 each). Explanation notes the urgent-first trade-off. (Sources computed by nearest-first: C takes south 40 + north 60; A takes 10 from north; B takes 10 from north — 80 north + 40 south total.)

## 5. Output schema

```ts
type AllocationProposal = {
  policy: "URGENT_THEN_FAIR";
  skus: string[];
  transfers: { pointId: string; shelterId: string; sku: string; quantity: number }[];
  bundles: { index: number; pointId: string; shelterId: string; sku: string; quantity: number }[];
  perShelter: {
    shelterId: string; sku: string;
    requested: number; delivered: number; committed: number; actionable: number;
    proposed: number; remainingUnmet: number;
    reasonCodes: string[]; explanation: string;
  }[];
  metricsBySku: {
    sku: string;
    requested: number; delivered: number; committed: number; actionable: number;
    available: number; proposed: number; remainingUnmet: number;
    minCoveragePermille: number | null;             // null when no requested > 0 need
    proposedMinCoveragePermille: number | null;
    bundles: number; estimatedKm: number;
  }[];
  warnings: string[];
};
```

`remainingUnmet = max(0, actionable - proposed)`. Coverage in permille to avoid display floats; API/UI formats.

## 6. Explanation rules

Explanations are generated in the pure domain layer from the computed allocation and fixed reason codes. No LLM. Each shelter/sku sentence must be true for the actual result.

> **Authoritative templates:** the exact templates and cause-clause wording live in `packages/domain/src/explain.ts` and are specified in [Part 02 — SCOPE](../parts/part-02-domain/SCOPE.md#packagesdomain). The example strings below are illustrative only; never copy them as hardcoded fixture output. `perShelter[].explanation` is the only explanation field on a plan (there is no separate top-level `explanation`).

Reason codes (subset as applicable):
- `URGENT_FIRST` — served from urgent group before standard needs.
- `FAIR_SHARE` — allocation raised the minimum coverage across competing needs.
- `LIMITED_STOCK` — unmet remains because available stock was exhausted.
- `LOCKED_IN_TRANSIT` — this need has committed/in-transit stock not available for reallocation (context note; numbers from counters).
- `NO_ACTIONABLE_NEED` — requested already covered by delivered + committed, or requested = 0 (confirmed zero).
- `OVER_COMMITTED` — requested < delivered + committed (e.g., need lowered mid-route); no new allocation proposed.
- `NO_STOCK` — no available stock for this SKU at all.
- `URGENT_UNMET` — urgent need still has remaining unmet after using available stock.

Example strings (computed, not hardcoded):
- `"120 blankets available for 300 requested. Standard needs shared fairly: 40 each; 180 remains unmet."`
- `"You requested 100 blankets. 40 delivered/committed and 40 proposed; 60 remains unmet because available stock was shared fairly across standard needs."`
- `"Urgent need at Shelter C was funded before standard needs; no stock remained for standard needs."`
- `"Requested 0 — confirmed no current need for this SKU."`

Do not claim a single cause where multiple factors apply; list all applicable reason codes and let the per-shelter line summarize the net result.

## 7. Edge cases

| Case | Result |
|---|---|
| No available stock | Valid proposal with no transfers/bundles; all actionable needs remain unmet; explanations include `NO_STOCK`/`LIMITED_STOCK` |
| No needs for a SKU | Processed SKUs = SKUs (after `skuFilter`) that have at least one input need row. A SKU with no need rows is omitted from `skus`, `metricsBySku`, transfers, bundles, and `perShelter` (no zero-denominator metric row is fabricated). If a processed SKU has no need with `requested > 0`, its `minCoveragePermille` and `proposedMinCoveragePermille` are `null`. If no SKU is processed, return an empty proposal (`skus: []`, empty arrays) — approval will later yield `EMPTY_PLAN`. |
| `requested = 0` | Excluded from allocation; listed as confirmed zero (`NO_ACTIONABLE_NEED`) |
| `delivered + committed > requested` | Excluded from further allocation; `OVER_COMMITTED` shown; no auto-cancel |
| Need decrease after approval | Treated as new revision; allocator only deals with current counters; existing locked stock untouched |
| All stock needed by urgent needs | Urgent served first by fair share among urgent needs; standard group gets 0 and `LIMITED_STOCK`/`URGENT_UNMET` reasons |
| Need larger than 60 | Split into multiple bundles (60-cap) at each source; across sources if needed |
| > 20 bundles | `PLAN_TOO_LARGE`; no plan written; scope smaller (fixture never hits this) |
| Unknown/missing distance | API uses fixture matrix; if a pair is missing, treat as ineligible edge with warning (`NO_ROUTE`) and exclude only that source for that shelter; do not invent 0 km |
| Duplicate needs for same shelter+sku | Impossible in model (single SKU key); fixture prevents it |

## 8. Tests (pure domain)

- 120 blankets vs 3×100 standard → 40/40/40, 180 unmet, min coverage 400 permille, 3 bundles, 14 km with fixture distances/sources.
- Urgent far shelter vs near standard shelter → urgent funded first; remaining stock fair-shares; reason codes match.
- 30 jackets vs A=20/B=15 → A 15, B 15, sources/bundles as in §4.
- Zero stock → empty proposal, correct warnings/zero denominator null.
- Over-committed need → no additional proposal for it; `OVER_COMMITTED` reason.
- Bundle splitting: 100 → 60+40; 120 → 60+60; 61 → 60+1.
- Determinism: reversed input arrays produce identical transfers/bundles (sort internally by stable IDs/orders).
- Conservation within proposal: sum proposed per stock ≤ available; per need proposed ≤ actionable.
- No reserved/in-transit stock ever appears as a source.
