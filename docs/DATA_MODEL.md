# Grace — Data Model & Transactions (MVP)

[← README](README.md) · v2.0 MVP

## 1. Conventions

- DynamoDB, one table `grace`, on-demand, single region, AWS-owned encryption.
- All quantities are non-negative integers in a SKU's base unit. No floats for stock.
- IDs are deterministic for seeded data and server-generated for new plans/tasks where noted; timestamps are UTC ISO-8601 strings.
- Every campaign item shares `PK = CAMPAIGN#<campaignId>` (`<campaignId>` = `winter-demo` in fixture). No GSIs in the MVP; fixture partition is small (bounded campaign, ≤ ~500 items). Reads query the campaign partition and page through all items.
- `version` on stock, need and task items increments on every update and is used in condition expressions. Campaign `revision` increments on allocation-relevant mutations.
- "Strong read" means normal `GetItem`/`Query` on the base table (strongly consistent; no eventually-consistent GSI involved).

## 2. Stock conservation

For each `(pointId, sku)` row:

```
receivedTotal = available + reserved + inTransit + delivered + lost
```

All buckets are integers ≥ 0. `inTransit` includes picked-up units that are unresolved custody (not yet received and not yet reconciled). Every bucket change happens in one DynamoDB transaction together with a ledger row.

### Bucket transitions

| Event | available | reserved | inTransit | delivered | lost |
|---|---:|---:|---:|---:|---:|
| Receive stock (`q`) | `+q` | | | | |
| Approve plan / create task (`q`) | `-q` | `+q` | | | |
| Cancel pre-pickup task (`q`) | `+q` | `-q` | | | |
| Confirm pickup (`q`) | | `-q` | `+q` | | |
| Shelter receives `r` | | | `-r` | `+r` | |
| Resolve unresolved `q` as RETURNED | `+q` | | `-q` | | |
| Resolve unresolved `q` as LOST | | | `-q` | | `+q` |
| Resolve unresolved `q` as DELIVERED | | | `-q` | `+q` | |

`receivedTotal` increases only on stock receipt.

## 3. Need accounting

One need per `(shelterId, sku)`:

```
actionable = max(0, requested - delivered - committed)
overCommitted = requested < delivered + committed   (derived, not stored)
```

- `requested`: current asked quantity (editable at any time; integer ≥ 0).
- `delivered`: units confirmed received at this shelter for this SKU.
- `committed`: units promised by approved tasks: pre-pickup reserved units plus picked-up/in-transit units still reliably expected. Partial remainder marked "not expected" is removed from `committed`, reopening `actionable`; it stays in stock `inTransit` until resolved.
- Proposals never modify needs. Approval adds to `committed`. Need edits modify only `requested`/`urgent`/`updatedAt` and bump campaign revision.
- A need with `requested = 0` is a confirmed zero (shown as zero, not as unknown). A missing need row is shown as "not assessed" in the UI; seeded fixture has all rows it needs.

### Need deltas

| Event | delivered | committed |
|---|---:|---:|
| Approve plan task of `q` | | `+q` |
| Shelter receipt of `r` | `+r` | `-r` |
| Same receipt, remainder `u` marked **not expected** | | `-u` |
| Same receipt, remainder marked **expected** | | unchanged (still committed) |
| Cancel pre-pickup task of `q` | | `-q` |
| Resolve unresolved `u` as RETURNED or LOST | | unchanged (already removed) |
| Resolve unresolved `u` as DELIVERED | `+u` | unchanged (already removed) |

Worked check: request 100, no prior units, task 40.
- After approval: delivered 0, committed 40, actionable 60.
- Receive 35 of 40, remainder 5 not expected: delivered 35, committed decreases by 35 then by 5 → 0, actionable 65 (the 5 reopens); stock: inTransit 40→5, delivered 35; task: PARTIALLY_RECEIVED, receivedQty 35, unresolvedQty 5, remainingExpected false.
- If remainder 5 were still expected: delivered 35, committed 5, actionable 60; stock inTransit 5.

## 4. Entity table

| Entity | SK pattern | Required fields |
|---|---|---|
| Campaign meta | `META` | `campaignId, name, state: ACTIVE, revision, bundleCapacity (60), distances (map pointId→shelterId→km), updatedAt` |
| Collection point | `POINT#<pointId>` | `pointId, name, order` |
| Stock | `STOCK#<pointId>#<sku>` | `pointId, sku, available, reserved, inTransit, delivered, lost, receivedTotal, version, updatedAt` |
| Shelter | `SHELTER#<shelterId>` | `shelterId, name, order` |
| Need | `NEED#<shelterId>#<sku>` | `needId ("<shelterId>__<sku>"), shelterId, sku, requested, delivered, committed, urgent, updatedAt, version` |
| Plan | `PLAN#<planId>` | `planId, status: DRAFT|APPROVED, inputRevision, policy: "URGENT_THEN_FAIR", scope: {sku?}, skus, transfers, bundles, perShelter, metricsBySku, warnings, createdAt, createdBy, approvedAt?, approvedBy?, version` (per-shelter explanations live in `perShelter[].explanation`; no separate top-level `explanation`) |
| Task (bundle) | `TASK#<taskId>` | `taskId, planId, index, pointId, shelterId, sku, quantity, state, claimedBy?, claimedAt?, pickedUpAt?, receivedQty, unresolvedQty, remainingExpected?, receivedAt?, cancelledAt?, cancelledBy?, cancelReason?, resolvedAt?, version, updatedAt` |
| Movement | `MOVE#<movementId>` | `movementId, type, pointId, sku, taskId?, planId?, needId?, quantity, bucketDeltas{available,reserved,inTransit,delivered,lost}, actorId, actorRole, occurredAt, requestId?, note?` |

- `transfers[]`: aggregate per `(pointId, shelterId, sku)`: `{pointId, shelterId, sku, quantity}`.
- `bundles[]`: flattened proposed tasks: `{index, pointId, shelterId, sku, quantity}` with `1 ≤ quantity ≤ bundleCapacity`. Flattening preserves order: transfer order then chunk order.
- Task IDs at approval: `task-<planId>-<two-digit index>` (index starts at 1). Plan approval is the only task creation path, so IDs are unique and retry checks work by plan state + revision.
- Movement IDs: deterministic per transition (`move-<taskId>-approve`, `move-<taskId>-pickup`, `move-<taskId>-cancel`, `move-<taskId>-resolve-<outcome.toLowerCase()>` e.g. `move-task-...-resolve-returned`), and for multi-use receipts / stock receiving use the client-supplied `requestId` (`move-receive-<requestId>`, `move-stock-<requestId>`); the item SK is `MOVE#<movementId>`. Movement puts use `attribute_not_exists(PK)`. Duplicate delivery of the same `requestId` fails the transaction and returns `409 DUPLICATE_REQUEST`; client refetches.
- `TASK` seeds: seed creates stock rows for every collection point × SKU (even if zero) and needs only for seeded demand pairs; missing need = not assessed.

## 5. State machines

### Plan

```
DRAFT ──approve (revision + balances ok)──▶ APPROVED
DRAFT ──campaign revision changes─────────▶ STALE (derived: inputRevision !== meta.revision)
```

Stored `status` is `DRAFT` or `APPROVED`. Effective state is STALE whenever `status = DRAFT && inputRevision !== meta.revision`. No background writer marks plans stale. Only the latest DRAFT matters; old drafts simply become stale.

### Task

```
OPEN ──claim──▶ CLAIMED ──pickup──▶ PICKED_UP ──receive──▶ PARTIALLY_RECEIVED ──receive──▶ DELIVERED
  │               │                     │                         │
  └───────────────┴──cancel (pre-pickup, coordinator)──▶ CANCELLED
                                                               (PARTIALLY_RECEIVED with remainingExpected=false can have unresolved custody resolved by coordinator; receivedQty never decreases; unresolvedQty becomes 0)
```

Rules:
- Claim: volunteer; `OPEN → CLAIMED`; sets `claimedBy`, clears none; stock/need untouched; no campaign revision bump.
- Pickup: claiming volunteer only; `CLAIMED → PICKED_UP`; bumps campaign revision.
- Receive: destination shelter operator or coordinator; `PICKED_UP | PARTIALLY_RECEIVED` with `remainingExpected !== false` and `quantity - receivedQty > 0`; bumps revision.
  - `receivedQuantity` integer `0..outstanding`.
  - `outstandingAfter = quantity - (receivedQty + receivedQuantity)`.
  - If `outstandingAfter === 0`: state `DELIVERED`, `unresolvedQty = 0`, `remainingExpected = null`.
  - Else state `PARTIALLY_RECEIVED`, `unresolvedQty = outstandingAfter`, `remainingExpected = remainingExpectedFlag`.
- Cancel: coordinator; only `OPEN` or `CLAIMED`; bumps revision. A `PICKED_UP`/`PARTIALLY_RECEIVED`/`DELIVERED` task cannot be cancelled.
- Resolve unresolved: coordinator; only `PARTIALLY_RECEIVED` with `remainingExpected = false` and `unresolvedQty > 0`; outcome `RETURNED | LOST | DELIVERED`; bumps revision. Sets `unresolvedQty = 0`, `resolvedAt = now`; task state stays `PARTIALLY_RECEIVED` (closed partial). Never changes `receivedQty`.
- `receivedQty` is monotonically non-decreasing. Nothing ever reports more delivered than received.

## 6. Transaction recipes

All commands are implemented in the API Lambda. Each transaction's condition failures mean **zero writes**. On `TransactionCanceledException` caused by transient `TransactionConflict` (two concurrent transactions touching the campaign meta item), retry the transaction once against re-read state if no condition was the cause; never report success before commit.

### 6.1 Receive stock — coordinator

Request: `{pointId, sku, quantity > 0, requestId, reason?}`.

Transaction:
1. Update `STOCK#pointId#sku`: `available += q, receivedTotal += q, version += 1, updatedAt = now`; condition `attribute_exists(PK) AND version = :v`.
2. Put `MOVE#move-stock-<requestId>`: `RECEIVE_STOCK`, bucket delta `available +q`; condition `attribute_not_exists(PK)`.
3. Update `META`: `revision += 1`; condition `attribute_exists(PK)`.

Duplicate requestId fails step 2 → `409 DUPLICATE_REQUEST`. Stale stock version → `409 VERSION_CONFLICT` (client refreshes board; the form is a single increment, not a delta from client state, so it may be retried with a new requestId after refresh).

### 6.2 Create/update need — shelter (own) or coordinator

`PATCH /needs/{needId}` request: `{expectedVersion, requested?, urgent?}` (at least one field).

Strong-read need plus meta. Validate ownership. Compute new values and derived `actionable`/`overCommitted`.

Transaction:
1. Update `NEED#<shelterId>#<sku>`: set fields, `version += 1, updatedAt = now`; condition `version = :v`.
2. Update `META`: `revision += 1`; condition `attribute_exists(PK)`.

No stock or task rows change. Any DRAFT plan now has `inputRevision < meta.revision` → stale. Response includes new revision, need, `actionable`, `overCommitted`.

`POST /needs` (only if a need row doesn't exist): Put need with `delivered=0, committed=0` condition `attribute_not_exists(PK)`, plus revision bump. In the seeded fixture all needed rows exist; this endpoint is for completeness.

### 6.3 Generate plan — coordinator (single Put, no stock/need writes)

1. Strong-read `META`, all stock/point/need/shelter items (campaign partition) for the selected scope (all SKUs unless `sku` given).
2. Run pure `proposeAllocation` ([ALLOCATION_ENGINE.md](ALLOCATION_ENGINE.md)).
3. If proposed bundles > 20 → `422 PLAN_TOO_LARGE`; no write.
4. Put `PLAN#<planId>` with `status = DRAFT`, `inputRevision = meta.revision`, computed transfers/bundles/metrics/explanation, `version = 1`. No transaction needed; if the revision changes immediately after, the new plan is stale (derived) and approval rejects it.

### 6.4 Approve plan — coordinator (atomic)

Request: `{expectedRevision}`.

1. Strong-read `META`, `PLAN#<planId>`, every referenced `STOCK` and `NEED`.
2. Reject (`409`/`422`, zero writes) unless:
   - plan exists and `status = DRAFT`; else `409 INVALID_TRANSITION`
   - `plan.inputRevision = expectedRevision = meta.revision`; else `409 STALE_PLAN` with `currentRevision`
   - campaign state ACTIVE
   - bundles non-empty (`422 EMPTY_PLAN` if none)
   - compute aggregate stock deltas per `(pointId, sku)`; each `stock.available >= delta`
   - compute aggregate need deltas per `(shelterId, sku)`; each `need.requested - need.delivered - need.committed >= delta`
   - unique action count ≤ 95 (see below)
3. `TransactWriteItems`:
   - **Meta** update: `revision = expected + 1, updatedAt = now`; condition `revision = :expected AND state = :active`.
   - **Plan** update: `status = APPROVED, approvedAt, approvedBy, version += 1`; condition `status = :draft AND inputRevision = :expected`.
   - **Per stock row** (aggregate delta `dq`): `available -= dq, reserved += dq, version += 1, updatedAt = now`; condition `version = :stockV AND available >= :dq`.
   - **Per need row** (aggregate delta `dq`): `committed += dq, version += 1, updatedAt = now`; condition `version = :needV AND committed <= :maxCommittedBefore` where `maxCommittedBefore = requested - delivered - dq` (computed in handler; ensures `actionable >= dq` and no over-commit).
   - **Per bundle**: Put `TASK#task-<planId>-<index>`: state `OPEN`, `receivedQty = 0`, `unresolvedQty = 0`, `remainingExpected = null`, `version = 1`; condition `attribute_not_exists(PK)`.
   - **Per bundle**: Put `MOVE#move-<taskId>-approve`: type `PLAN_APPROVED`, bucket delta `{available: -q, reserved: +q}`; condition `attribute_not_exists(PK)`.
4. Action count = `2 + S + N + 2T` where `S` = distinct stock rows, `N` = distinct needs, `T` = bundles. With `T ≤ 20`, `S ≤ 12`, `N ≤ 30` the worst is 84, under the 95 target and DynamoDB's 100-item transaction limit. If exceeded, return `422 PLAN_TOO_LARGE` before writing.
5. On transaction failure: read meta/plan to classify: already approved → `409 INVALID_TRANSITION`; revision changed → `409 STALE_PLAN` (include current revision); otherwise `409 STALE_PLAN` or `409 INSUFFICIENT_STOCK` with zero writes. Never partially commit.

### 6.5 Claim task — volunteer (single conditional update)

Request: `{expectedVersion}`.

Update `TASK#<taskId>`: `state = CLAIMED, claimedBy = actorId, claimedAt = now, version += 1, updatedAt = now`; condition `state = OPEN AND version = :v`. On failure return `409 TASK_ALREADY_CLAIMED` if now claimed, else `409 INVALID_TRANSITION`/`VERSION_CONFLICT`. No stock or need writes; no revision bump. No ledger row (custody buckets unchanged).

### 6.6 Confirm pickup — claiming volunteer (transaction)

Request: `{expectedVersion}`.

Strong-read task and stock row. Validate actor is `claimedBy`.

Transaction:
1. Update task: `state = PICKED_UP, pickedUpAt = now, version += 1, updatedAt = now`; condition `state = CLAIMED AND claimedBy = :actor AND version = :v`.
2. Update stock at `(pointId, sku)`: `reserved -= q, inTransit += q, version += 1, updatedAt = now`; condition `version = :stockV AND reserved >= :q`.
3. Put `MOVE#move-<taskId>-pickup`: type `PICKUP`, bucket delta `{reserved: -q, inTransit: +q}`; condition `attribute_not_exists(PK)`.
4. Update meta: `revision += 1`; condition `attribute_exists(PK)`.

Need `committed` stays unchanged (still reliably expected/in transit).

### 6.7 Confirm receipt — destination shelter operator or coordinator (transaction)

Request: `{receivedQuantity, remainingExpected, expectedVersion, requestId, note?}`.

Validate role/ownership; strongly read task, stock, need, meta. Task must be `PICKED_UP` or `PARTIALLY_RECEIVED` with `remainingExpected !== false`; `outstanding = quantity - receivedQty`; `0 ≤ receivedQuantity ≤ outstanding`; `expectedVersion = task.version`.

Let `r = receivedQuantity`, `u = outstanding - r` (remaining after this receipt).

Transaction:
1. Update task:
   - If `u = 0`: `state = DELIVERED, receivedQty += r, unresolvedQty = 0, remainingExpected = null, receivedAt = now, version += 1`.
   - Else: `state = PARTIALLY_RECEIVED, receivedQty += r, unresolvedQty = u, remainingExpected = :flag, receivedAt = now, version += 1`.
   - Condition `(#state = PICKED_UP OR #state = PARTIALLY_RECEIVED) AND version = :v AND (attribute_not_exists(remainingExpected) OR remainingExpected <> :false)`.
2. Update stock: `inTransit -= r, delivered += r, version += 1, updatedAt = now`; condition `version = :stockV AND inTransit >= :r`.
3. Update need: `delivered += r, committed -= committedReduction, version += 1, updatedAt = now`, where `committedReduction = r + (remainingExpected === false ? u : 0)`; condition `version = :needV AND committed >= :committedReduction`. (If `r = 0` and `remainingExpected = true`, stock/need update can be skipped; still update task/ledger/revision.)
4. Put `MOVE#move-receive-<requestId>`: type `RECEIPT` (or `PARTIAL_RECEIPT`), bucket delta `{inTransit: -r, delivered: +r}`, `taskId`, `requestId`; condition `attribute_not_exists(PK)`.
5. Update meta: `revision += 1`; condition `attribute_exists(PK)`.

Duplicate requestId → movement put condition fails → `409 DUPLICATE_REQUEST`, zero writes. Return updated task, need, stock, revision.

### 6.8 Cancel task before pickup — coordinator (transaction)

Request: `{expectedVersion, reason}`.

Strong-read task/stock/need. Task must be `OPEN` or `CLAIMED`.

Transaction:
1. Update task: `state = CANCELLED, cancelledAt = now, cancelledBy = actor, cancelReason = reason, version += 1, updatedAt = now`; condition `(#state = OPEN OR #state = CLAIMED) AND version = :v`.
2. Update stock: `reserved -= q, available += q, version += 1, updatedAt = now`; condition `version = :stockV AND reserved >= :q`.
3. Update need: `committed -= q, version += 1, updatedAt = now`; condition `version = :needV AND committed >= :q`.
4. Put `MOVE#move-<taskId>-cancel`: type `CANCEL`, bucket delta `{reserved: -q, available: +q}`; condition `attribute_not_exists(PK)`.
5. Update meta: `revision += 1`; condition `attribute_exists(PK)`.

Return updated task/stock/need/revision. A revised plan can then use the freed `available` stock.

### 6.9 Resolve unresolved custody — coordinator (transaction)

Request: `{outcome: RETURNED|LOST|DELIVERED, expectedVersion}`.

Task must be `PARTIALLY_RECEIVED`, `remainingExpected = false`, `unresolvedQty = q > 0`; `q` is resolved in full (partial resolution not in MVP). Strong-read task/stock/need.

Transaction:
1. Update task: `unresolvedQty = 0, remainingExpected = null, resolvedAt = now, version += 1, updatedAt = now`; condition `state = PARTIALLY_RECEIVED AND remainingExpected = :false AND unresolvedQty = :q AND version = :v`.
2. Update stock:
   - `RETURNED`: `inTransit -= q, available += q`; delta `{inTransit: -q, available: +q}`.
   - `LOST`: `inTransit -= q, lost += q`; delta `{inTransit: -q, lost: +q}`.
   - `DELIVERED`: `inTransit -= q, delivered += q`; delta `{inTransit: -q, delivered: +q}`.
   - Always `version += 1`; condition `version = :stockV AND inTransit >= :q`.
3. If `DELIVERED`: update need `delivered += q, version += 1`; condition `version = :needV`. (Committed was already reduced when the remainder was declared not expected; do not subtract again.) For `RETURNED`/`LOST`, need is unchanged.
4. Put `MOVE#move-<taskId>-resolve-<outcome>`: type `RESOLVE_<OUTCOME>`, bucket delta from step 2, `quantity = q`; condition `attribute_not_exists(PK)`.
5. Update meta: `revision += 1`; condition `attribute_exists(PK)`.

Return updated task/stock/need/revision.

## 7. Reads

- `GET /board` queries the campaign partition, pages through all results, groups by entity prefix, derives effective plan state (`DRAFT` + revision mismatch → `STALE`), `actionable`, `overCommitted`, summary metrics per SKU, and returns the latest plan per status plus active tasks and recent movements (limit 50 default).
- `GET /shelter` filters to the session's `shelterId` (only own needs/tasks/explanation).
- `GET /volunteer/tasks` returns OPEN tasks plus tasks where `claimedBy = session.userId`.
- Bounded fixture: reads are single-partition queries with no scans. If the campaign partition ever exceeds one page (~1 MB), pagination in the handler still handles it; revisit data layout post-hackathon.

## 8. Fixture seed

Seeded via `scripts/seed.ts` (never a public endpoint):
- Campaign `winter-demo`: revision 1, bundleCapacity 60, distances map.
- Points: `point-north` (order 1), `point-south` (order 2).
- Shelters: `shelter-a` (1), `shelter-b` (2), `shelter-c` (3).
- Stock rows for each point × SKU:
  - `blanket`: north available 80, south available 40 (receivedTotal 120).
  - `jacket`: north available 18, south available 12 (receivedTotal 30).
- Needs (all standard/urgent=false initially, delivered 0, committed 0):
  - `shelter-a__blanket` requested 100; `shelter-b__blanket` 100; `shelter-c__blanket` 100.
  - `shelter-a__jacket` 20; `shelter-b__jacket` 15.
- Distances (km, one-way proxy):
  - north → A 2, B 5, C 9
  - south → A 4, B 3, C 6
- Personas: `coordinator`, `shelter-a-op`, `shelter-b-op`, `shelter-c-op`, `vol-1`, `vol-2`.

Reset deletes only items under `PK = CAMPAIGN#winter-demo` and re-seeds; never runs from a public route or in production mode.
