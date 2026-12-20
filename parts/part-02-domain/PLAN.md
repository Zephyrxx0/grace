# Part 02 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Contracts: error codes, enums, fixture

1. Add `zod` dependency to `@grace/contracts` (runtime) — used by API and web later too.
2. `packages/contracts/src/error-codes.ts`:
   ```ts
   export const ERROR_CODES = [
     'INVALID_INPUT','UNAUTHENTICATED','FORBIDDEN','NOT_FOUND','STALE_PLAN',
     'TASK_ALREADY_CLAIMED','INVALID_TRANSITION','VERSION_CONFLICT',
     'INSUFFICIENT_STOCK','DUPLICATE_REQUEST','OVER_COMMITTED',
     'PLAN_TOO_LARGE','EMPTY_PLAN','INTERNAL_ERROR',
   ] as const;
   export type ErrorCode = (typeof ERROR_CODES)[number];
   export type AppErrorShape = { code: ErrorCode; message: string; details?: Record<string, unknown> };
   ```
3. `packages/contracts/src/fixture.ts`: export all constants from SCOPE. Keep plain frozen objects/arrays, integer quantities. Include `PERSONAS` as `{personaId, displayName, role, shelterId}[]` (shelterId `null` for coordinator/volunteers).
4. `packages/contracts/test/fixture.test.ts`: integrity checks from SCOPE.
5. `src/index.ts` re-exports every module.

## Step 2 — Contracts: Zod request schemas and view types

- Put request schemas in `src/schemas.ts`. Use `.strict()` on every object; use `z.number().int()` for integers; `z.string().uuid()` for `requestId`; `z.string().min(1).max(200)` for reasons/notes.
- For `patchNeedRequest`, add `.refine(v => v.requested !== undefined || v.urgent !== undefined, 'At least one field is required')`.
- For `generatePlanRequest`, allow `{}` and `{sku?: string}`; unknown keys fail.
- Define TS view/DTO types here (used by API and web):
  - `StockView {sku, available, reserved, inTransit, delivered, lost, receivedTotal, version}`
  - `NeedView {needId, shelterId, sku, requested, delivered, committed, actionable, urgent, overCommitted, version, updatedAt}`
  - `TaskView {taskId, planId, index, pointId, pointName, shelterId, shelterName, sku, quantity, state, claimedBy?, claimedByName?, claimedAt?, pickedUpAt?, receivedQty, unresolvedQty, remainingExpected?, receivedAt?, cancelledAt?, cancelledBy?, cancelReason?, resolvedAt?, version, updatedAt}`
  - `PlanView {planId, policy, status, effectiveStatus: 'DRAFT'|'STALE'|'APPROVED', inputRevision, scope, skus, transfers, bundles, perShelter, metricsBySku, warnings, createdAt, createdBy, approvedAt?, approvedBy?, version}`
  - `MovementView {movementId, type, pointId, pointName?, shelterId?, shelterName?, taskId?, planId?, sku, quantity, bucketDeltas, actorId, actorRole, actorName, occurredAt, requestId?, note?}`
  - `BoardResponse`, `ShelterResponse`, `VolunteerTasksResponse`, `ActivityResponse` — shapes as described in parts 04 and 07 (keep them in contracts so web can import them).

## Step 3 — Domain: errors + math

`packages/domain/src/errors.ts`:

```ts
import type { ErrorCode } from '@grace/contracts';
export class DomainError extends Error {
  constructor(public readonly code: ErrorCode, message: string, public readonly details?: Record<string, unknown>) {
    super(message); this.name = 'DomainError';
  }
}
```

`math.ts`: `actionable`, `isOverCommitted`, `coveragePermille`, and `summarizeSkus(campaign)` returning the per-SKU summary rows:

- `available/reserved/inTransit/delivered/lost` summed over all stock rows for the SKU.
- `requested/committed/actionable` summed over needs for the SKU; `urgentActionable` = sum of actionable for urgent needs.
- `minCoveragePermille` = min over needs with `requested > 0` of `coveragePermille(delivered + committed, requested)`; `null` if none.
- Reuse the exact same formulas in allocator metrics (`proposedMinCoveragePermille` uses `delivered + committed + proposed`).

Tests: `requested=100, delivered=35, committed=0` → actionable 65, overCommitted false; `requested=30, delivered=35` → actionable 0, overCommitted true; `coveragePermille(35,100)=350`; `coveragePermille(0,0)=null`; `coveragePermille(50,40)=1000`.

## Step 4 — Domain: state machines and effect functions

Design each function as **validate → compute new objects + deltas**; never mutate inputs.

```ts
type ActorRef = { sub: string; role: Role };
type StockBuckets = { available: number; reserved: number; inTransit: number; delivered: number; lost: number };
type Deltas = Partial<StockBuckets>;  // applied arithmetically; all zero keys omitted or included as 0
```

Rules to implement exactly (see [DATA_MODEL](../../docs/DATA_MODEL.md#3-need-accounting) and §6):

| Function | Guard | Task | Stock delta | Need delta |
|---|---|---|---|---|
| `applyClaim(task, actor, now)` | state OPEN; actor role VOLUNTEER | CLAIMED, `claimedBy`, `claimedAt`, version+1 | none | none |
| `applyPickup(task, actor, now)` | state CLAIMED; `task.claimedBy === actor.sub` | PICKED_UP, `pickedUpAt`, version+1 | reserved −q, inTransit +q | none |
| `applyReceive(task, need, stock, input, now)` | state PICKED_UP or (PARTIALLY_RECEIVED and remainingExpected === true); `outstanding = quantity - receivedQty`; `0 ≤ r ≤ outstanding` | see below | inTransit −r, delivered +r | delivered +r; committed −(r + (flag === false ? u : 0)) |
| `applyCancel(task, actor, now, reason)` | state OPEN or CLAIMED (coordinator; role checked by repo) | CANCELLED, `cancelledAt/By`, `cancelReason`, version+1 | reserved −q, available +q | committed −q |
| `applyResolve(task, actor, outcome, now)` | state PARTIALLY_RECEIVED, remainingExpected === false, unresolvedQty > 0 | unresolvedQty 0, remainingExpected null, `resolvedAt`, version+1, state stays PARTIALLY_RECEIVED | inTransit −u + (available OR lost OR delivered +u by outcome) | delivered +u only if DELIVERED |

`applyReceive` details: `u = outstanding - r`; if `u === 0` → DELIVERED, `unresolvedQty = 0`, `remainingExpected = null`; else PARTIALLY_RECEIVED, `unresolvedQty = u`, `remainingExpected = flag`; always `receivedQty += r`, `receivedAt = now`, version+1. Note `r = 0` is legal (with either flag).

Rejected transitions throw `DomainError` with:
- wrong state → `INVALID_TRANSITION`
- pickup by non-claimant → `FORBIDDEN`
- r out of range → `INVALID_INPUT`
- need/stock guard failures (would make buckets negative or committed negative) → `INSUFFICIENT_STOCK` / `INVALID_TRANSITION` as appropriate.

Also implement `assertConservation(stock)` and a helper `applyStockDelta(stock, delta, now)` used by repo (throws `INSUFFICIENT_STOCK` if any bucket would go negative).

Tests (`state.test.ts`): for each function — happy path with exact numbers, each rejected state, wrong actor, bounds (`r = -1`, `r = outstanding + 1`), conservation after each happy path. Key case: 40 picked up, receive 35 with `remainingExpected=false` → task PARTIALLY_RECEIVED rq 35 uq 5 flag false; stock inTransit 5 delivered 35; need delivered 35 committed −40. Same with `true` → committed −35 only.

## Step 5 — Domain: allocator

`packages/domain/src/allocator.ts`.

Helper functions (export for tests):
- `waterFill(group, stockLeft)` → `Map<needKey, allocated>`.
  - Need state: `base = delivered + committed`, `requested`, `allocated = 0`.
  - Loop while stockLeft > 0:
    - candidates = group needs with `allocated < actionable` (recompute actionable = `requested - base` since actionable = max(0, requested - base) and we only include positive ones).
    - if none, break.
    - pick candidate minimizing ratio `(base + allocated) / requested`; compare `a.num * b.den` vs `b.num * a.den` with integers (use `BigInt` only if products exceed `Number.MAX_SAFE_INTEGER` — with caps 10000 they won't; plain multiplication fine). Tie → lower `(shelter.order, shelter.id)`.
    - `allocated++`, `stockLeft--`.
  - Unit loop is bounded by total available stock (≤ 2 points × 10000 per receive, fixture ~120). Do not optimize prematurely; if a test with large numbers gets slow, batch equal-ratio steps later.
- Source assignment as described in SCOPE; produce `transfers` in exact iteration order.
- Bundle split helper `splitBundles(transfers, bundleCapacity)` → `bundles` with 1-based indexes.
- Metric builder per SKU; `estimatedKm` uses `distances[pointId]?.[shelterId]` (transfer came from an eligible point so it exists).
- Total bundle cap 20 → `DomainError('PLAN_TOO_LARGE', ...)` (before returning, after all SKUs).
- Build `perShelter` for every input need (including excluded ones) in `(sku, shelter.order, shelter.id)` order with reason codes and explanation from `explain.ts`.
- Warnings array as defined in SCOPE.

`test/allocator.test.ts` must include:
1. **Fixture all SKUs** — deep-equal expected transfers, bundles, perSku metrics, total km 24, 6 bundles.
2. **Blankets only** (`skuFilter: "blanket"`) — 3 bundles, km 14, metrics as table.
3. **Urgent far shelter**: stock 120, urgent C (order 3) requested 100, standard A 100, B 100 → C 100, A 10, B 10; sources: C takes 80 north + 20 south (if south has 40 — compute nearest: C nearest south 6 km before north 9 km! So C takes south 40, north 60; then A 10 north (2 km), B 10 north? north remaining 80−60=20; A takes 10 → north 70? wait north stock = 80: C takes 60 of north, A takes 10 north, B: south 0 → north 10 (5 km). Let the test assert computed outputs from the rule; do not hardcode wrong sources — write the expected numbers after running once, and check invariants: C proposed 100, A 10, B 10, sum ≤ available, `URGENT_FIRST` reason present, `URGENT_UNMET` absent, standard reasons include `LIMITED_STOCK`.
4. **Zero stock** — no transfers/bundles; every actionable need has `NO_STOCK` + `LIMITED_STOCK`; metrics `available 0, proposed 0, remainingUnmet = actionable, proposedMinCoveragePermille 0`.
5. **No needs for a SKU** — SKU with no input need rows is omitted from `skus`/`metricsBySku`/transfers/bundles; a processed SKU whose only need has `requested = 0` gets `minCoveragePermille: null`, `proposedMinCoveragePermille: null`; no needs at all → empty proposal.
6. **`requested = 0`** — excluded, reason `NO_ACTIONABLE_NEED`, explanation "Requested 0 …".
7. **Over-committed** — excluded, `OVER_COMMITTED`, no allocation.
8. **Splits** — 100→60+40, 120→60+60, 61→60+1 (direct tests of split helper).
9. **> 20 bundles** — construct input yielding 21 bundles → throws `PLAN_TOO_LARGE`.
10. **Determinism** — shuffle points/shelters/stocks/needs arrays → identical output (use a small deterministic shuffle helper, not `Math.random`).
11. **Conservation** — per point/sku sum of transfers ≤ available; per need proposed ≤ actionable.
12. **Missing distance** — one pair missing → source skipped, `NO_ROUTE` warning; if unsourceable, proposed reduced accordingly and transfer sum = proposed.

## Step 6 — Explain tests

`test/explain.test.ts`: assert each template branch appears with the right numbers; assert no hardcoded fixture strings (e.g. explanation for requested 100 in a different stock scenario shows the actual numbers).

## Step 7 — Verify and commit

```bash
pnpm --filter @grace/contracts test
pnpm --filter @grace/domain test
pnpm -r typecheck
# grep check: no aws-sdk / react / next imports, no Date.now / Math.random in packages/domain
git add -A && git commit -m "feat(domain): contracts, fixture, pure allocator and state transitions"
```

## Pitfalls

- **Float ratios:** never compare `allocated/requested` as floats; cross-multiply integers.
- **Tie-break order:** `(shelter.order, shelter.id)` — write a comparator and reuse it everywhere (water-fill ties, source-assignment iteration, perShelter ordering).
- **Bundle order:** transfers are produced in assignment order; bundles keep that order; indexes are global across SKUs starting at 1.
- **Do not use `Date` or `crypto.randomUUID` in domain:** `now` and `actor` come in as parameters; the repo generates ids/requestIds.
- **Exact actionability at approval:** `applyReceive`'s `committedReduction` must equal `r + (flag === false ? u : 0)`; the repo checks `committed >= reduction`.
- **`skus` in plan:** record the SKUs actually processed (filtered by `skuFilter`) so `/board` and `/shelter` can show the scope.
