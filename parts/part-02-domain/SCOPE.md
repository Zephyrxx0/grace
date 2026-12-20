# Part 02 — Contracts, Fixture & Pure Domain

[← Parts index](../README.md) · Prev: [Part 01](../part-01-foundation/SCOPE.md) · Next: [Part 03](../part-03-data/SCOPE.md)

## Goal

All Grace business logic as pure TypeScript with tests: stock/need math, task state machines and effect calculations, the deterministic allocator, explanations, and the seeded fixture. **No AWS, no React, no clock, no randomness, no network.**

## Depends on

Part 01 (workspace, Vitest, typecheck).

## In scope

### `packages/contracts`

- `src/error-codes.ts` — `ERROR_CODES` union + `ErrorCode` type:
  `INVALID_INPUT`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `STALE_PLAN`, `TASK_ALREADY_CLAIMED`, `INVALID_TRANSITION`, `VERSION_CONFLICT`, `INSUFFICIENT_STOCK`, `DUPLICATE_REQUEST`, `OVER_COMMITTED`, `PLAN_TOO_LARGE`, `EMPTY_PLAN`, `INTERNAL_ERROR`.
  Also `AppErrorShape` (`{code, message, details?}`).
- `src/fixture.ts` — static campaign fixture constants:
  - `CAMPAIGN_ID = "winter-demo"`, name "Winter Blanket Run", `BUNDLE_CAPACITY = 60`, initial revision 1.
  - `SKUS = ["blanket", "jacket"]` (sorted order = plan order).
  - Points: `point-north` ("North Depot", order 1), `point-south` ("South Depot", order 2).
  - Shelters: `shelter-a` ("Oak Shelter", 1), `shelter-b` ("Maple Shelter", 2), `shelter-c` ("Pine Shelter", 3).
  - Distances (km, one-way proxy): north→a 2, north→b 5, north→c 9, south→a 4, south→b 3, south→c 6.
  - Stock: blanket north available 80 / receivedTotal 80, south 40; jacket north 18, south 12 (all other buckets 0, version 1).
  - Needs (delivered 0, committed 0, urgent false, version 1): `shelter-a__blanket` 100, `shelter-b__blanket` 100, `shelter-c__blanket` 100, `shelter-a__jacket` 20, `shelter-b__jacket` 15.
  - Personas (static, not DynamoDB): the six personas listed in [parts README](../README.md#global-conventions-apply-in-every-part).
- `src/schemas.ts` — Zod schemas (`.strict()` everywhere so unknown body fields fail):
  - enums: `role`, `taskState` (`OPEN|CLAIMED|PICKED_UP|PARTIALLY_RECEIVED|DELIVERED|CANCELLED`), `planStatus` (`DRAFT|APPROVED`), `movementType` (`RECEIVE_STOCK|PLAN_APPROVED|PICKUP|RECEIPT|CANCEL|RESOLVE_RETURNED|RESOLVE_LOST|RESOLVE_DELIVERED`), `resolveOutcome` (`RETURNED|LOST|DELIVERED`).
  - request schemas:
    - `sessionRequest { personaId }`
    - `receiveStockRequest { pointId, sku, quantity int 1..10000, requestId uuid, reason? max 200 chars }`
    - `createNeedRequest { shelterId?, sku, requested int 0..10000, urgent? boolean }`
    - `patchNeedRequest { requested? 0..10000, urgent?, expectedVersion int ≥ 1 }` with refinement: at least one of `requested`/`urgent`
    - `generatePlanRequest { sku? }` (omit = all SKUs)
    - `approvePlanRequest { expectedRevision int ≥ 1 }`
    - `taskVersionRequest { expectedVersion int ≥ 1 }` (claim, pickup)
    - `receiveTaskRequest { receivedQuantity int ≥ 0, remainingExpected boolean, expectedVersion ≥ 1, requestId uuid, note? max 200 }`
    - `cancelTaskRequest { expectedVersion ≥ 1, reason string 1..200 }`
    - `resolveTaskRequest { outcome resolveOutcome, expectedVersion ≥ 1 }`
  - entity/view types: `StockRow`, `NeedView`, `TaskView`, `VolunteerTaskView`, `MovementView`, `PlanView`, `BoardResponse`, `ShelterResponse`, `VolunteerTasksResponse`, `ActivityResponse` (TS types; Zod only for inputs).
- `test/fixture.test.ts` — fixture integrity: unique ids, orders unique, complete point×shelter distance matrix, stock row per point×sku, needs reference existing shelters/skus, quantities are integers ≥ 0, exactly 6 personas.

### `packages/domain`

- `src/errors.ts` — `DomainError extends Error` with `code: ErrorCode`, optional `details`.
- `src/math.ts`:
  - `actionable(need) = Math.max(0, requested - delivered - committed)`
  - `isOverCommitted(need) = requested < delivered + committed`
  - `coveragePermille(base, requested)` → `null` if `requested <= 0`, else `Math.floor(1000 * Math.min(base, requested) / requested)`
  - `summarizeSkus(...)` helper used later by board views (available/reserved/inTransit/delivered/lost sums, requested/committed/actionable sums, `urgentActionable`, `minCoveragePermille` over needs with `requested > 0`, `null` if none).
- `src/state.ts` — pure guards + effect functions (no I/O, no clock — callers pass `now` and `actor`):
  - `assertCanClaim(task)` / `applyClaim(task, actor, now)` → OPEN → CLAIMED; sets `claimedBy`, `claimedAt`, version +1.
  - `applyPickup(task, actor, now)` → requires CLAIMED and `task.claimedBy === actor.sub`; → PICKED_UP; stock `reserved -= q`, `inTransit += q`; need unchanged.
  - `applyReceive(task, need, stock, input, now)` → requires state `PICKED_UP` or (`PARTIALLY_RECEIVED` with `remainingExpected === true`); `outstanding = quantity - receivedQty`; `0 ≤ receivedQuantity ≤ outstanding`; computes:
    - `u = outstanding - receivedQuantity`
    - task: `receivedQty += receivedQuantity`; if `u === 0` → `DELIVERED`, `unresolvedQty = 0`, `remainingExpected = null`; else `PARTIALLY_RECEIVED`, `unresolvedQty = u`, `remainingExpected = flag`; `receivedAt = now`.
    - stock: `inTransit -= receivedQuantity`, `delivered += receivedQuantity`.
    - need: `delivered += receivedQuantity`; `committed -= receivedQuantity + (flag === false ? u : 0)`.
  - `applyCancel(task, actor, now, reason)` → requires `OPEN` or `CLAIMED`; → CANCELLED; stock `reserved -= q`, `available += q`; need `committed -= q`.
  - `applyResolve(task, need, stock, outcome, now)` → requires `PARTIALLY_RECEIVED`, `remainingExpected === false`, `unresolvedQty > 0`; task `unresolvedQty = 0`, `remainingExpected = null`, `resolvedAt = now` (state stays `PARTIALLY_RECEIVED`); stock `inTransit -= u` plus `available += u` (RETURNED) / `lost += u` (LOST) / `delivered += u` (DELIVERED); need `delivered += u` only for DELIVERED.
  - `assertConservation(stock)` → throws if any bucket < 0 or `receivedTotal !== available + reserved + inTransit + delivered + lost`.
  - Each `apply*` returns new objects + an effect descriptor `{stockDelta, needDelta, movementBucketDeltas}` for the repo layer.
- `src/allocator.ts` — `proposeAllocation(input): AllocationProposal` per [ALLOCATION_ENGINE](../../docs/ALLOCATION_ENGINE.md):
  - Input: `{ skuFilter?, bundleCapacity, points[{id, order}], shelters[{id, order}], distances, stocks[{pointId, sku, available}], needs[{shelterId, sku, requested, delivered, committed, urgent}] }`.
  - Process SKUs independently in ascending SKU order (filtered by `skuFilter`). Process only SKUs that have at least one input need row; a SKU with no needs is omitted from `skus`/`metricsBySku` (see ALLOCATION_ENGINE §7).
  - Exclude needs with `actionable = 0`: reason `NO_ACTIONABLE_NEED` (covers `requested = 0` and already-covered), or `OVER_COMMITTED` when `requested < delivered + committed`.
  - Groups: urgent needs first, then standard. Water-fill one unit at a time to the need with lowest `(delivered + committed + allocatedSoFar) / requested` among needs in the group with `allocatedSoFar < actionable`; compare ratios exactly with integer cross-multiplication (no floats); ties by `(shelter.order, shelter.id)` asc. Stop when group is full or stock is exhausted; leftover stock flows from urgent to standard.
  - Source assignment: needs iterated in allocation order = urgent group then standard group, each sorted by `(shelter.order, shelter.id)`. For each need, take from points sorted by `(distance km asc, pointId asc)` with remaining stock. Skip points with missing distance (no invented 0 km); if a need cannot be fully sourced, reduce its `proposed` by the unsourced amount and add reason `NO_ROUTE` + warning.
  - Bundles: for each transfer `(pointId, shelterId, sku, q)` in assignment order, split into chunks of `bundleCapacity` (full chunks then remainder, e.g. 100 → 60+40). Flatten transfers then chunks → `bundles[{index starting at 1, pointId, shelterId, sku, quantity}]`.
  - If total bundles > 20 (`MAX_BUNDLES`), throw `DomainError("PLAN_TOO_LARGE")`.
  - Metrics per SKU (`requested, delivered, committed, actionable, available, proposed, remainingUnmet, minCoveragePermille, proposedMinCoveragePermille, bundles, estimatedKm`). `estimatedKm = sum over bundles of distance(point, shelter)` (one-way proxy, one trip per bundle).
  - `perShelter` entries for every input need (sorted by sku asc, then shelter order/id): `{shelterId, sku, requested, delivered, committed, actionable, proposed, remainingUnmet, reasonCodes, explanation}`.
  - `warnings: string[]` (e.g. `URGENT_UNMET:<shelterId>:<sku>`, `NO_STOCK:<sku>`, `NO_ROUTE:<pointId>:<shelterId>`).
- `src/explain.ts` — reason codes and human sentences built from the computed numbers only:
  - Reason codes: `URGENT_FIRST`, `FAIR_SHARE`, `LIMITED_STOCK`, `LOCKED_IN_TRANSIT` (when `committed > 0`), `NO_ACTIONABLE_NEED`, `OVER_COMMITTED`, `NO_STOCK`, `URGENT_UNMET`, `NO_ROUTE`.
  - Templates (adapt numbers, don't hardcode fixture values):
    - `requested = 0`: "Requested 0 — confirmed no current need for this SKU."
    - `OVER_COMMITTED`: "Requested {req} is below delivered {del} + committed {com}. No new allocation; coordinator review needed."
    - `actionable = 0` (not over): "Requested {req} is already covered by delivered {del} + committed {com}."
    - otherwise: "You requested {req}. {del} delivered and {com} committed; {prop} proposed; {unmet} remains unmet." plus one cause clause per applicable reason: `NO_STOCK` → "No available stock for this SKU."; `LIMITED_STOCK` → "Available stock ran out."; `URGENT_FIRST`/`URGENT_UNMET` → "Urgent needs were funded first."
- `test/math.test.ts`, `test/state.test.ts`, `test/allocator.test.ts`, `test/explain.test.ts`.

## Out of scope (do NOT build yet)

- DynamoDB items/transactions, seed scripts, HTTP handlers, auth tokens, React UI.
- Any strategy selector, CP-SAT/Python, tiers P1–P4, simulation, async work. One policy only: `URGENT_THEN_FAIR`.

## Fixture results the code must produce

All SKUs, fixture input, standard (no urgent), no prior delivered/committed:

| SKU | Transfers (in order) | Bundles | Metrics |
|---|---|---|---|
| `blanket` | north→a 40, south→b 40, north→c 40 | 1: north→a 40, 2: south→b 40, 3: north→c 40 | requested 300 · available 120 · proposed 120 · remainingUnmet 180 · minCoverage 0 · proposedMinCoverage 400 · bundles 3 · km 14 |
| `jacket` | north→a 15, south→b 12, north→b 3 | 4: north→a 15, 5: south→b 12, 6: north→b 3 | requested 35 · available 30 · proposed 30 · remainingUnmet 5 · minCoverage 0 · proposedMinCoverage 750 · bundles 3 · km 10 |

Combined: 6 bundles, `estimatedKm` total 24. Per-shelter: a blanket proposed 40 unmet 60; b blanket 40/60; c blanket 40/60; a jacket 15/5; b jacket 15/0.

## Exit checklist

- [ ] `packages/contracts` and `packages/domain` contain no AWS/React/Next imports and no `Date.now()`/`Math.random()` calls.
- [ ] All listed tests pass (`pnpm test`).
- [ ] Allocator fixture output matches the table above exactly (transfers, order, bundles, metrics, per-shelter).
- [ ] Urgent-far-shelter test: 120 stock, urgent C=100, standard A=100/B=100 → C 100, A 10, B 10; reasons include `URGENT_FIRST`.
- [ ] Edge tests: zero stock, `requested=0`, over-committed, 100→60+40, 120→60+60, 61→60+1, >20 bundles → `PLAN_TOO_LARGE`, shuffled input → identical output, conservation within proposal, missing route behavior.
- [ ] State tests cover every legal transition and every rejected transition with the right error code.
- [ ] `pnpm -r typecheck` passes.
- [ ] Committed.
