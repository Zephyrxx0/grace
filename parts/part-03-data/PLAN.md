# Part 03 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Config, client, keys, item shapes

1. `apps/api/src/config.ts`: `loadConfig(env = process.env)` returns `{appEnv, demoMode, tableName, sessionSecret, allowedOrigin, dynamodbEndpoint}`. Validate: `tableName` non-empty; `sessionSecret` length ≥ 32 (skip the secret check when running seed scripts — pass `{requireSessionSecret:false}`); `demoMode` parsed from `'true'|'false'`; `appEnv` default `local`. Throw a clear error listing missing vars.
2. `apps/api/src/errors.ts`:
   ```ts
   import type { ErrorCode } from '@grace/contracts';
   export class AppError extends Error {
     constructor(public readonly code: ErrorCode, message: string, public readonly details?: Record<string, unknown>) { super(message); this.name = 'AppError'; }
   }
   ```
   Add helper factories or just construct inline.
3. `apps/api/src/repo/client.ts`: `createDocClient({endpoint})` → `DynamoDBClient({region: process.env.AWS_REGION ?? 'ap-south-1', endpoint})` + `DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } })`. Only pass `endpoint` when `DYNAMODB_ENDPOINT` is set (deployed Lambda must use the real endpoint).
4. `keys.ts`:
   ```ts
   export const pk = () => 'CAMPAIGN#winter-demo';
   export const sk = {
     meta: 'META',
     point: (id: string) => `POINT#${id}`,
     stock: (pointId: string, sku: string) => `STOCK#${pointId}#${sku}`,
     shelter: (id: string) => `SHELTER#${id}`,
     need: (shelterId: string, sku: string) => `NEED#${shelterId}#${sku}`,
     plan: (id: string) => `PLAN#${id}`,
     task: (id: string) => `TASK#${id}`,
     movement: (id: string) => `MOVE#${id}`,
   };
   export const movementId = {
     stock: (requestId: string) => `move-stock-${requestId}`,
     approve: (taskId: string) => `move-${taskId}-approve`,
     pickup: (taskId: string) => `move-${taskId}-pickup`,
     cancel: (taskId: string) => `move-${taskId}-cancel`,
     receive: (requestId: string) => `move-receive-${requestId}`,
     resolve: (taskId: string, outcome: string) => `move-${taskId}-resolve-${outcome.toLowerCase()}`,
   };
   ```
5. `items.ts`: item interfaces exactly as in [DATA_MODEL](../../docs/DATA_MODEL.md#4-entity-table) plus mappers `stockItemToRow`, `needItemToView`, `taskItemToView`, `planItemToPlan`, `movementItemToView`. Keep `PK`/`SK` out of API DTOs.
   - Task `remainingExpected` stored as boolean or `null` (DynamoDB fine with null).
   - Plan stores `policy: 'URGENT_THEN_FAIR'`, `scope` (e.g. `{sku?: string}`), `skus`, `transfers`, `bundles`, `perShelter`, `metricsBySku`, `warnings`, `inputRevision`, `status`, `version`, `createdAt`, `createdBy`.
   - Movement stores `shelterId` whenever the event belongs to a task (derive from task/plan bundle).

## Step 2 — Reads (`read.ts`)

- `loadCampaign(doc, table)`: loop `QueryCommand` with `KeyConditionExpression: 'PK = :pk'`, `ExpressionAttributeValues: {':pk': pk()}`, `ExclusiveStartKey: last`; collect items. Group into typed arrays:
  - points sorted `order asc`, shelters sorted `order asc`, stocks sorted `(pointId, sku)`, needs sorted `(shelterId, sku)`, plans sorted `createdAt asc`, tasks, movements sorted `occurredAt asc`.
  - `meta` required; throw `NOT_FOUND` if missing (unseeded table).
- Getters use `GetCommand` on single keys; missing → return `null`.
- Partial-page safety: always paginate; no `Scan`.

## Step 3 — Commands (`commands.ts`)

Create as `createCommands({doc, table, now = () => new Date().toISOString(), newId = () => crypto.randomUUID()})` so tests can inject deterministic clock/ids if needed (integration tests can use real ones).

Common helpers:
- `updateStock(stock, delta, now)` → new view via `applyStockDelta` (domain) or throw `INSUFFICIENT_STOCK`.
- `movement(...)` builder: id, type, pointId, shelterId?, taskId?, planId?, needId?, sku, quantity, bucketDeltas with all 5 keys (zeros filled), actorId = actor.sub, actorRole = actor.role, occurredAt = now, requestId?, note?.
- `runTransaction(doc, items)` wrapper: catch `TransactionCanceledException`; if reasons include `TransactionConflict` → rethrow a typed marker so caller reruns its logical function once; otherwise throw a `ConditionalFailure` marker for the caller's classifier.

Implement in this order:

### 3.1 receiveStock
- Load point & stock row; unknown point/sku → `NOT_FOUND` / `INVALID_INPUT`. (sku must be in `SKUS`; point must exist.)
- Tx items:
  1. Update `STOCK#` — `SET available = available + :q, receivedTotal = receivedTotal + :q, #v = #v + :one, updatedAt = :now`; condition `attribute_exists(PK) AND #v = :v`.
  2. Put `MOVE#move-stock-<requestId>` (`RECEIVE_STOCK`, delta `{available:+q}`); condition `attribute_not_exists(PK)`.
  3. Update `META` — `SET revision = revision + :one, updatedAt = :now`; condition `attribute_exists(PK)`.
- Return `{stock: updated, movement, revision: meta.revision + 1}`.
- Classify failure: movement item exists → `DUPLICATE_REQUEST`; else `VERSION_CONFLICT`.

### 3.2 createNeed / patchNeed
- `needId = "${shelterId}__${sku}"`. Validate sku in `SKUS`, shelter exists.
- create: condition `attribute_not_exists(PK)` on PutItem; meta revision+1. Exists → `INVALID_TRANSITION`.
- patch: read need; `FORBIDDEN` for shelter mismatch (check before loading need: derive `needId.split('__')[0]`); version mismatch → `VERSION_CONFLICT`; compute `actionable` before and after; update `requested`/`urgent` + `version+1` + `updatedAt` condition `#v = :v`; meta revision+1. Use plain `TransactWriteItems` so need+meta share the transaction.
- `impact.note`: `"In-transit/reserved stock is unchanged."`

### 3.3 createPlan
- Snapshot `loadCampaign()`; build `AllocationInput` from meta, points, shelters, stocks (available only), needs.
- `skuFilter`: if input.sku provided and not in `SKUS` → `INVALID_INPUT`; if provided, filter needs/stocks mentally via allocator; plan `scope = {sku}` (or `{}`).
- Run `proposeAllocation`; catch DomainError → rethrow as AppError (PLAN_TOO_LARGE etc.).
- `planId = 'plan-' + newId()`; PutItem `PLAN#<planId>` with `attribute_not_exists(PK)`.
- No revision bump. Return plan view.

### 3.4 approvePlan (the critical transaction)
Pre-read: meta, plan, all stock rows referenced by bundles (aggregate per `(pointId, sku)`), all needs referenced (aggregate per `(shelterId, sku)`). Build:
- `stockDelta[(pointId, sku)] += bundle.quantity`
- `needDelta[(shelterId, sku)] += bundle.quantity`
Pre-checks (throw before any write):
- plan missing → `NOT_FOUND`
- `plan.status !== 'DRAFT'` → `INVALID_TRANSITION`
- `plan.inputRevision !== meta.revision || input.expectedRevision !== meta.revision` → `STALE_PLAN` details `{currentRevision: meta.revision}`
- `meta.state !== 'ACTIVE'` → `INVALID_TRANSITION`
- `bundles.length === 0` → `EMPTY_PLAN`
- `bundles.length > 20` or `2 + S + N + 2*T > 95` → `PLAN_TOO_LARGE`
- for each stock row: missing or `available < dq` → `INSUFFICIENT_STOCK`
- for each need row: missing or `requested - delivered - committed < dq` → `INSUFFICIENT_STOCK`
Tx items (order is irrelevant for atomicity but keep stable):
- META update: `revision = :expected + 1`, condition `revision = :expected AND #state = :active`
- PLAN update: `status = :approved, approvedAt, approvedBy, #v = #v + :one`, condition `status = :draft AND inputRevision = :expected AND #v = :planV`
- per stock row: `available = available - :dq, reserved = reserved + :dq, #v = #v + :one`, condition `#v = :rowV AND available >= :dq`
- per need row: `committed = committed + :dq, #v = #v + :one`, condition `#v = :rowV AND committed <= :maxCommittedBefore` with `maxCommittedBefore = requested - delivered - dq`
- per bundle: Put task (`attribute_not_exists`): taskId `task-${planId}-${String(index).padStart(2,'0')}`, state OPEN, receivedQty 0, unresolvedQty 0, remainingExpected null, version 1, updatedAt now, pointId, shelterId, sku, quantity, planId, index.
- per bundle: Put movement `PLAN_APPROVED` (delta available −q, reserved +q), taskId, planId, shelterId, quantity.
- Return `{plan: approvedPlan, tasks, revision: meta.revision + 1, summary}`.
Failure classifier as in SCOPE.

### 3.5 claimTask
- Read task (+ campaign meta for the current revision); if task missing → `NOT_FOUND`.
- `UpdateCommand`: `SET #state = :claimed, claimedBy = :actor, claimedAt = :now, #v = #v + :one, updatedAt = :now`; condition `#state = :open AND #v = :v`. If pre-read version ≠ `input.expectedVersion` while OPEN → return `VERSION_CONFLICT` early; the condition still protects the race.
- On `ConditionalCheckFailedException`: re-read and classify (see SCOPE).
- Return `{task, revision}` where `revision` is the campaign meta revision read for this call (claim itself does not bump it).

### 3.6 pickupTask / cancelTask / resolveTask
Follow the transaction lists in [DATA_MODEL](../../docs/DATA_MODEL.md#6-transaction-recipes) §6.6, §6.8, §6.9 using `applyPickup` / `applyCancel` / `applyResolve` outputs for new values and bucket deltas.
- All include META `revision + 1` (condition attribute_exists).
- Movement `attribute_not_exists(PK)`.
- Stock/need update conditions include row `version = :rowV` and lower-bound checks (`reserved >= :q`, `committed >= :q`, `inTransit >= :u`, `committed >= :committedReduction`).
- Classify by re-reading task (+ movement existence where relevant) as in SCOPE.

### 3.7 receiveTask
Most subtle — follow DATA_MODEL §6.7 and `applyReceive`:
- Pre-read task, stock (task.pointId/task.sku), need (task.shelterId/task.sku), meta. Role/ownership check first (shelter must match task.shelterId; wrong role → FORBIDDEN; missing task → NOT_FOUND after auth check).
- Compute `outstanding = task.quantity - task.receivedQty`; validate `0 ≤ receivedQuantity ≤ outstanding` → else `INVALID_INPUT`; `expectedVersion === task.version` else `VERSION_CONFLICT`; state/flag not receivable → `INVALID_TRANSITION`.
- `applyReceive` gives new task, stock delta `{inTransit:-r, delivered:+r}`, need delta `{delivered:+r, committed:-(r + (flag===false ? u : 0))}`.
- Tx items:
  1. task Update — set state, receivedQty, unresolvedQty, remainingExpected, receivedAt, `#v + 1`, updatedAt; condition `(#state = :pickedUp OR #state = :partial) AND #v = :v AND (attribute_not_exists(remainingExpected) OR remainingExpected <> :false)`. For the state-set use `if_not_exists`? No — just `SET #state = :newState, ...`.
  2. stock Update (always include when r > 0; when r = 0 skip or apply zero update — if skipped, still fine): `inTransit = inTransit - :r, delivered = delivered + :r, #v + 1, updatedAt`; condition `#v = :stockV AND inTransit >= :r`.
  3. need Update (when `r > 0` or `committedReduction > 0`): `delivered = delivered + :r, committed = committed - :cr, #v + 1, updatedAt`; condition `#v = :needV AND committed >= :cr`.
  4. movement Put `MOVE#move-receive-<requestId>` RECEIPT delta `{inTransit:-r, delivered:+r}`; condition `attribute_not_exists(PK)`.
  5. META update revision+1.
- Classifier: movement exists → `DUPLICATE_REQUEST`; else as SCOPE.
- Return `{task, need, stock, revision}`.

## Step 4 — Views (`views.ts`)

Pure functions from `{meta, points, shelters, stocks, needs, plans, tasks, movements}` + `PERSONAS`. Exact output shapes (contracts types from Part 02):

- **Board** (`BoardResponse.data`):
  - `campaign {id, name, state, revision, bundleCapacity, asOf}`
  - `points [{pointId, name, order, stock:[{sku, available, reserved, inTransit, delivered, lost, receivedTotal, version}]}]` (stock sorted sku asc)
  - `shelters [{shelterId, name, order, needs:[{needId, sku, requested, delivered, committed, actionable, urgent, overCommitted, version, updatedAt}]}]` (needs sorted sku asc)
  - `summaryBySku` — from `summarizeSkus`: `{sku, available, reserved, inTransit, delivered, lost, requested, committed, actionable, urgentActionable, minCoveragePermille}`
  - `plans {latestDraft: PlanView|null, latestApproved: PlanView|null}`
    - latestDraft = DRAFT plans max by `(createdAt, planId)`; `effectiveStatus = inputRevision === revision ? 'DRAFT' : 'STALE'`
    - latestApproved = APPROVED plans max by `(approvedAt ?? createdAt, planId)`; `effectiveStatus = 'APPROVED'`
  - `tasks: TaskView[]` — all tasks sorted `updatedAt desc, taskId asc`; enrich `pointName`, `shelterName`, `claimedByName` (from personas; null if unknown)
  - `activity: MovementView[]` — newest first `occurredAt desc, movementId desc`, limit 50; enrich `actorName`, `pointName`, `shelterName`
- **Shelter** (`ShelterResponse.data`): `{shelter:{shelterId, name}, needs:[own NeedView], tasks:[own TaskView], explanation: {planId, effectiveStatus, inputRevision, stale, rows:[perShelter rows for this shelter]} | null, revision}`
  - explanation uses latestDraft if present else latestApproved; `stale = plan.inputRevision !== revision`.
- **VolunteerTasks** (`VolunteerTasksResponse.data`): `{open: VolunteerTaskView[], mine: VolunteerTaskView[]}` where `VolunteerTaskView = TaskView + {distanceKm: number|null}`.
  - `open` = state OPEN, sorted `taskId asc`; `mine` = `claimedBy === personaId`, sorted `updatedAt desc`.
- **Activity** (`ActivityResponse.data`): `{movements: MovementView[]}`.

All builders must not mutate input; date strings passed through as ISO.

## Step 5 — Seed / reset scripts

- `scripts/lib/ensure-table.ts`: `ensureTable(doc, tableName)` → `DescribeTable`; on `ResourceNotFoundException` call `CreateTable` (PK S, SK S, on-demand, SSE true) and wait until ACTIVE (poll `DescribeTable` ~10× 500ms).
- `scripts/lib/env.ts`: `scriptEnv()` reads `APP_ENV` (default `local`); `if (appEnv === 'production') { console.error('Refusing to run in production'); process.exit(1); }`; returns `{tableName, appEnv, endpoint, region}` with dummy local creds when endpoint set (in `.env.example`).
- `scripts/seed.ts`:
  - build items from fixture (`buildSeedItems(now)` exported from a shared `apps/api/src/seed-fixture.ts` for reuse in tests): meta `{PK, SK:'META', campaignId, name, state:'ACTIVE', revision:1, bundleCapacity:60, distances, updatedAt}`, points, shelters, stock (buckets from fixture, version 1, updatedAt), needs (requested, delivered 0, committed 0, urgent false, version 1, updatedAt, createdAt).
  - if endpoint set → `ensureTable`; else `DescribeTable` must succeed else exit with clear message.
  - `BatchWriteItem` in chunks of 25 (PutRequest), retry `UnprocessedItems` with small backoff.
  - print counts only (no data dumps).
- `scripts/reset.ts`: guard; `ensureTable` if endpoint set; paginate query to collect keys; `BatchWriteItem` DeleteRequest chunks of 25 (retry unprocessed); then call the same seed function.
- Verify manually:
  ```bash
  docker compose up -d dynamodb
  pnpm seed:local
  pnpm reset:local
  ```
  and (with a one-off script or test) confirm item count 15 and no non-campaign items touched.

## Step 6 — Integration test harness

- `tests/integration/vitest.config.ts`: `test: { include: ['tests/integration/**/*.test.ts'], hookTimeout: 30000, testTimeout: 20000, pool: 'forks', fileParallelism: false }` (repo is shared state — run test files serially or give each file its own table; serial is simplest).
- `tests/integration/helpers.ts`:
  - env defaults: `TABLE_NAME=grace-test`, `DYNAMODB_ENDPOINT=http://localhost:8000`, `AWS_REGION=ap-south-1`, `AWS_ACCESS_KEY_ID=local`, `AWS_SECRET_ACCESS_KEY=local`, `SESSION_SECRET` dummy ≥32.
  - `beforeAll`: `ensureTable(doc, 'grace-test')`; `beforeEach`: delete campaign prefix in `grace-test` then `seed` (use `buildSeedItems`).
  - `makeRepo()`; `actorCoordinator`, `actorVolunteer1`, `actorVolunteer2`, `actorShelterA` constants matching PERSONAS.
  - `assertConservation(repo)` helper reading all stocks.
- Write `repo.test.ts` with one `describe` per command and the test IDs from SCOPE; use `Promise.allSettled` for concurrency (T03, T06, T18).
- `conservation.test.ts`: deterministic RNG (e.g. mulberry32 with fixed seed); loop building valid-ish random operations from current snapshot (`receiveStock` random point/sku/qty, `createPlan`, `approvePlan` latest draft, `claim`, `pickup`, `receive` full/partial with flag, `cancel`, `resolve`, `patchNeed` random requested/urgent). Wrap each call in try/catch (errors expected); after every call assert conservation and versions non-negative. Ensure the loop actually exercises approvals/claims/receipts by choosing an operation that is currently legal with high probability (check current state before calling).

## Step 7 — Verify and commit

```bash
docker compose up -d dynamodb
pnpm seed:local
pnpm reset:local
pnpm test:integration
pnpm -r typecheck
pnpm --filter @grace/api build
git add -A && git commit -m "feat(data): single-table repository, transactions, seed/reset, integration tests"
```

## Pitfalls

- **DocumentClient numbers:** keep quantities as plain JS numbers (integers); do not use `wrapNumbers`.
- **Reserved keywords:** `status`, `state`, `version` need `ExpressionAttributeNames` (`#state`, `#v`). `committed`, `requested`, `available`, `reserved`, `inTransit`, `receivedTotal` are fine but be consistent.
- **Undefined optional attributes:** with `removeUndefinedValues: true`, omit optional task fields rather than writing `undefined`. `remainingExpected` is `null` initially and in DELIVERED state — DynamoDB `NULL` works; the condition `attribute_not_exists(remainingExpected) OR remainingExpected <> :false` handles both null and absent.
- **Transaction item cap:** DynamoDB allows 100 items; check `2 + S + N + 2T ≤ 95` before writing and throw `PLAN_TOO_LARGE`.
- **Re-read vs retry:** only retry the *whole* command on `TransactionConflict`, once. `ConditionalCheckFailed` is a business outcome — classify, don't retry.
- **Claim error semantics:** already claimed/owned tasks return `TASK_ALREADY_CLAIMED`, cancelled tasks `INVALID_TRANSITION`, stale version on still-OPEN task `VERSION_CONFLICT`.
- **Receive duplicate:** check the movement item's existence *before* state classification so a replayed request always yields `DUPLICATE_REQUEST`.
- **Seed idempotency:** seed overwrites with the same fixture values except `updatedAt`; reset deletes only `CAMPAIGN#winter-demo`.
- **Test isolation:** integration tests use `grace-test`, never the dev `grace` table; run test files serially.
- **No `Scan`:** all campaign reads go through the partition query with pagination.
