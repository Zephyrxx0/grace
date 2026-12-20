# Part 03 — DynamoDB Repository, Seed/Reset & Transactions

[← Parts index](../README.md) · Prev: [Part 02](../part-02-domain/SCOPE.md) · Next: [Part 04](../part-04-api-reads/SCOPE.md)

## Goal

A single-table DynamoDB repository in `apps/api` that implements every read and every state-changing command from [DATA_MODEL](../../docs/DATA_MODEL.md) with conditional writes and atomic transactions — proven against DynamoDB Local, including concurrency and conservation. Plus deterministic seed/reset scripts.

## Depends on

Part 02 (contracts fixture, domain effects/allocator/errors).

## In scope

### Files

```text
apps/api/src/
  config.ts                  # env loading/validation (used by repo + API later)
  errors.ts                  # AppError class (code, message, details)
  repo/
    client.ts                # DynamoDBDocumentClient (endpoint from DYNAMODB_ENDPOINT if set)
    keys.ts                  # PK/SK builders
    items.ts                 # DynamoDB item shapes + mappers item <-> domain/view
    read.ts                  # loadCampaign(), getters
    commands.ts              # all write commands (below)
    index.ts                 # Repository factory createRepository({tableName, docClient})
  views.ts                   # board/shelter/volunteer DTO builders (pure, from campaign snapshot)
scripts/
  lib/ensure-table.ts        # local-only CreateTable if missing
  lib/env.ts                 # guard APP_ENV !== 'production'
  seed.ts                    # seed fixture
  reset.ts                   # delete campaign items + reseed
tests/
  integration/
    vitest.config.ts
    helpers.ts               # test table grace-test, reset before each test
    repo.test.ts             # transaction recipes & concurrency
    conservation.test.ts     # randomized invariant test
```

- Root scripts (in this part):
  - `"seed:local": "node --env-file-if-exists=apps/api/.env --import tsx scripts/seed.ts"`
  - `"reset:local": "node --env-file-if-exists=apps/api/.env --import tsx scripts/reset.ts"`
  - `"seed:demo": "node --import tsx scripts/seed.ts"` (no `.env`; caller sets `APP_ENV=demo`, `TABLE_NAME`, `AWS_REGION` + real credentials)
  - `"test:integration": "vitest run --config tests/integration/vitest.config.ts"`
- `apps/api` dependencies: `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, workspace links `@grace/contracts`, `@grace/domain`. Dev: `tsx`, `vitest`, `esbuild` already present.
- `views.ts` pure builders (used in Part 04 handlers; testable in Part 03 as well):
  - `buildBoard(snapshot, personas, activityLimit=50)` → `BoardResponse`
  - `buildShelter(snapshot, personas, shelterId)` → `ShelterResponse`
  - `buildVolunteerTasks(snapshot, personas, personaId)` → `VolunteerTasksResponse`
  - `buildActivity(snapshot, personas, limit)` → `MovementView[]`
  Exact shapes are defined in Parts 04 & 07; implement them now so Part 04 only wires HTTP.

### Actor model

```ts
type Actor = { sub: string; role: 'COORDINATOR'|'SHELTER'|'VOLUNTEER'; displayName: string; shelterId: string | null };
```

**Role and ownership checks live in repo commands** (not only in routes):

| Command | Allowed actor | Ownership rules |
|---|---|---|
| `receiveStock(actor, input)` | COORDINATOR | point must exist, sku valid |
| `createNeed(actor, input)` | COORDINATOR or SHELTER | SHELTER: shelterId forced to actor.shelterId; if body supplies a different shelterId → FORBIDDEN. COORDINATOR: shelterId required, must exist |
| `patchNeed(actor, needId, input)` | COORDINATOR or SHELTER | SHELTER: need.shelterId must equal actor.shelterId else FORBIDDEN (whether or not need exists → 403 preferred over leaking; repo checks needId prefix or lookup) |
| `createPlan(actor, input)` | COORDINATOR | — |
| `approvePlan(actor, planId, input)` | COORDINATOR | — |
| `claimTask(actor, taskId, input)` | VOLUNTEER | — |
| `pickupTask(actor, taskId, input)` | VOLUNTEER | `claimedBy === actor.sub` else FORBIDDEN |
| `receiveTask(actor, taskId, input)` | COORDINATOR or SHELTER | SHELTER: `task.shelterId === actor.shelterId` else FORBIDDEN |
| `cancelTask(actor, taskId, input)` | COORDINATOR | — |
| `resolveTask(actor, taskId, input)` | COORDINATOR | — |

Wrong role / ownership → `AppError('FORBIDDEN')`; missing entity → `AppError('NOT_FOUND')`.

### Commands (all return the updated domain objects + `revision`)

1. `receiveStock(actor, {pointId, sku, quantity, requestId, reason?})` — per DATA_MODEL §6.1. Transaction: update stock (available+q, receivedTotal+q, version+1), put movement `MOVE#move-stock-<requestId>` (condition attribute_not_exists), update meta revision+1. Returns `{stock, movement, revision}`. Duplicate requestId → `DUPLICATE_REQUEST`.
2. `createNeed(actor, {shelterId, sku, requested, urgent?})` — put need (condition attribute_not_exists) + meta revision+1 in a transaction. Exists → `INVALID_TRANSITION` (message "Need already exists; use PATCH"). Returns `{need, actionable, overCommitted, revision}`.
3. `patchNeed(actor, needId, {requested?, urgent?, expectedVersion})` — transaction: update need fields, version+1, updatedAt (condition version = :v), update meta revision+1. Returns `{need, actionable, overCommitted, revision, impact:{previousActionable, newActionable, lockedCommitted, note}}`.
4. `createPlan(actor, {sku?})` — strong-read campaign snapshot; call `proposeAllocation` (scope: all SKUs or `sku`; unknown sku → `INVALID_INPUT`); throw `PLAN_TOO_LARGE` from domain; `planId = "plan-" + crypto.randomUUID()`; `PutItem` DRAFT plan with `inputRevision = meta.revision`, `version: 1`, `createdAt: now`, `createdBy: actor.sub`. No transaction, no revision bump. Returns the plan.
5. `approvePlan(actor, planId, {expectedRevision})` — DATA_MODEL §6.4:
   - strong-read meta, plan, referenced stock rows and needs;
   - pre-checks: plan exists; plan.status === DRAFT else `INVALID_TRANSITION`; `plan.inputRevision === expectedRevision === meta.revision` else `STALE_PLAN` with `details.currentRevision`; meta.state === ACTIVE; bundles non-empty else `EMPTY_PLAN`; aggregate deltas per (pointId, sku) and (shelterId, sku); check stock.available ≥ delta else `INSUFFICIENT_STOCK`; check need `requested - delivered - committed ≥ delta` else `INSUFFICIENT_STOCK`; `2 + S + N + 2T ≤ 95` else `PLAN_TOO_LARGE`.
   - `TransactWriteItems` with meta (revision+1, condition revision = :expected AND state = ACTIVE), plan (APPROVED, approvedAt/By, version+1, condition status = DRAFT AND inputRevision = :expected), each stock row (available−dq, reserved+dq, version+1, condition version + `available >= :dq`), each need row (committed+dq, version+1, condition version + `committed <= :maxCommittedBefore` where maxCommittedBefore = requested − delivered − dq), each bundle → task item `TASK#task-<planId>-<NN>` (condition attribute_not_exists), each bundle → movement `MOVE#move-<taskId>-approve` `PLAN_APPROVED` with delta `{available:-q, reserved:+q}` (condition attribute_not_exists).
   - return `{plan, tasks, revision, summary:{tasksCreated, stockUpdates, needUpdates}}`.
6. `claimTask(actor, taskId, {expectedVersion})` — single conditional UpdateItem on task: `state = OPEN AND version = :v` → `CLAIMED`, claimedBy/At, version+1. No stock/need/revision/movement writes. Read the campaign meta revision alongside the task and return `{task, revision}` (revision is unchanged by claim, but the API response needs it).
7. `pickupTask(actor, taskId, {expectedVersion})` — transaction per §6.6: task (condition CLAIMED + claimedBy = actor + version), stock (reserved−q, inTransit+q, condition version + reserved ≥ q), movement `MOVE#move-<taskId>-pickup` type PICKUP delta `{reserved:-q, inTransit:+q}`, meta revision+1. Returns `{task, stock, revision}`.
8. `receiveTask(actor, taskId, {receivedQuantity, remainingExpected, expectedVersion, requestId, note?})` — transaction per §6.7 using `applyReceive` from domain:
   - task update with condition `(#state = PICKED_UP OR #state = PARTIALLY_RECEIVED) AND version = :v AND (attribute_not_exists(remainingExpected) OR remainingExpected <> :false)`;
   - stock update only if `receivedQuantity > 0` (inTransit−r, delivered+r, condition version + inTransit ≥ r);
   - need update always when `committedReduction > 0` or `r > 0` (delivered+r, committed−committedReduction, condition version + committed ≥ committedReduction);
   - movement `MOVE#move-receive-<requestId>` type RECEIPT, delta `{inTransit:-r, delivered:+r}` (condition attribute_not_exists);
   - meta revision+1.
   - task condition still required when only task/meta/movement change (e.g. r=0, flag=true: movement delta all zero, still written).
   - Returns `{task, need, stock, revision}`.
9. `cancelTask(actor, taskId, {expectedVersion, reason})` — §6.8: task OPEN|CLAIMED → CANCELLED, stock reserved−q available+q, need committed−q, movement `CANCEL`, meta revision+1. Returns `{task, stock, need, revision}`.
10. `resolveTask(actor, taskId, {outcome, expectedVersion})` — §6.9: task (unresolvedQty = u, remainingExpected false, version) → unresolvedQty 0, remainingExpected null, resolvedAt, version+1; stock inTransit−u plus outcome bucket; need delivered+u only for DELIVERED (and only when u > 0); movement `RESOLVE_<OUTCOME>`; meta revision+1. Returns `{task, stock, need, revision}`.

### Reads

- `loadCampaign()`: `Query` on `PK = CAMPAIGN#winter-demo`, paginate `LastEvaluatedKey`; group items into `{meta, points, shelters, stocks, needs, plans, tasks, movements}` sorted deterministically. Bounded fixture (~15 seed items; grows with tasks/movements). Strongly consistent default.
- Targeted getters for commands: `getMeta()`, `getPlan(id)`, `getTask(id)`, `getNeed(needId)`, `getStock(pointId, sku)`.

### Error classification on conditional failures

`TransactWriteItems` throws `TransactionCanceledException` with `CancellationReasons[].Code` (`ConditionalCheckFailed`, `TransactionConflict`, ...). Rules:

- If any reason is `TransactionConflict`: re-run the same logical operation once (re-read fresh state and retry the whole command). If it still fails, classify below.
- Otherwise **re-read** the relevant items and classify deterministically:
  - **approvePlan**: plan missing → `NOT_FOUND`; plan.status === APPROVED → `INVALID_TRANSITION`; `plan.inputRevision !== meta.revision` → `STALE_PLAN` with `currentRevision`; otherwise → `INSUFFICIENT_STOCK`.
  - **claimTask** (`UpdateItem` `ConditionalCheckFailedException`): task missing → `NOT_FOUND`; state in {CLAIMED, PICKED_UP, PARTIALLY_RECEIVED, DELIVERED} → `TASK_ALREADY_CLAIMED` details `{state, claimedByName?}`; state CANCELLED → `INVALID_TRANSITION`; state OPEN (version moved) → `VERSION_CONFLICT`.
  - **receiveTask**: if movement `MOVE#move-receive-<requestId>` exists → `DUPLICATE_REQUEST`; else task missing → `NOT_FOUND`; task DELIVERED or (PARTIALLY_RECEIVED and remainingExpected === false) → `INVALID_TRANSITION`; version mismatch while receivable → `VERSION_CONFLICT`; else → `INSUFFICIENT_STOCK`.
  - **pickupTask / cancelTask / resolveTask / patchNeed**: missing → `NOT_FOUND`; state no longer legal (PICKED_UP/PARTIALLY_RECEIVED/DELIVERED for cancel; unresolvedQty 0 or remainingExpected !== false for resolve) → `INVALID_TRANSITION`; version differs while still legal → `VERSION_CONFLICT`; bucket guard failed → `INSUFFICIENT_STOCK`. `receiveStock`: duplicate movement exists → `DUPLICATE_REQUEST`; else `VERSION_CONFLICT`.
- Never report success unless the transaction resolved without exception.

### Seed and reset scripts

- `scripts/lib/env.ts`: read `APP_ENV` (default `local`); if `APP_ENV === 'production'` print error and exit 1. Require `TABLE_NAME`. If `APP_ENV === 'demo'` and `DYNAMODB_ENDPOINT` is set → error ("DYNAMODB_ENDPOINT is not allowed with APP_ENV=demo") so a local `.env` can never redirect a demo seed; local runs require `DYNAMODB_ENDPOINT` for the create-table path.
- `scripts/seed.ts`: if local (`DYNAMODB_ENDPOINT` set) → `ensureTable` creates `TABLE_NAME` if missing; if demo (no endpoint) → verify table exists via `DescribeTable` (deployed table), error if missing. Seed items (BatchWriteItem in chunks ≤ 25, retry unprocessed): meta, 2 points, 3 shelters, 4 stock rows, 5 needs, plus 4 descriptive opening stock movements = 19 items. Opening movements do not alter stock or revision. Idempotent: Put overwrites stable fixture IDs. Seed timestamps are deterministic relative to script run time (ISO), versions 1.
- `scripts/reset.ts`: local-only (requires `DYNAMODB_ENDPOINT`; refuses `APP_ENV=production` and `APP_ENV=demo`); query campaign partition, batch-delete all items (chunks ≤ 25), then seed. Deletes **only** `PK = CAMPAIGN#winter-demo`. Never exposed as an API route, never run against the deployed demo table.
- Integration test helper creates/resets table `grace-test` (not `grace`) so the dev seed stays usable.

### Integration tests (DynamoDB Local)

`pnpm test:integration` with `DYNAMODB_ENDPOINT=http://localhost:8000` (helpers default it if unset, dummy creds, region `ap-south-1`).

| ID | Test |
|---|---|
| T01 | receiveStock 20 north blanket → available 100, receivedTotal 100, version+1, movement RECEIVE_STOCK, revision+1 |
| T02 | createPlan + approvePlan fixture blankets → transfers 40/40/40; 3 OPEN tasks; north 0/80/0, south 0/40/0; needs committed 40 each; revision+1; movements `PLAN_APPROVED` ×3 |
| T03 | Two concurrent `approvePlan` same plan/revision (`Promise.allSettled`) → exactly one succeeds; other `INVALID_TRANSITION` or `STALE_PLAN`; 3 tasks total, no double deltas |
| T04 | approve after `patchNeed` bump (expectedRevision stale) → `STALE_PLAN` with currentRevision; zero writes |
| T05 | approve after `receiveStock` bump → `STALE_PLAN`; the stock receipt remains |
| T06 | Two concurrent claims on same OPEN task → one success, one `TASK_ALREADY_CLAIMED`; stock unchanged; one claimedBy |
| T07 | claim → pickup by claimant → PICKED_UP; reserved−q, inTransit+q; need unchanged; revision+1; PICKUP movement |
| T08 | non-claimant pickup → `FORBIDDEN`; coordinator claim → `FORBIDDEN`; coordinator pickup → `FORBIDDEN`; no changes |
| T09 | 40 picked up; receive 35 remainingExpected=false → task PARTIALLY_RECEIVED rq35 uq5 flag false; stock inTransit 5 delivered 35; need delivered 35 committed −40; revision+1 |
| T10 | same but remainingExpected=true → need committed −35 only; task flag true |
| T11 | resend same receive requestId → `DUPLICATE_REQUEST`; no double change |
| T12 | receive 40 of 40 → DELIVERED; inTransit 0; delivered 40; need committed 0 delivered 40 |
| T13 | resolve 5 as RETURNED / LOST / DELIVERED → correct bucket and need; task unresolvedQty 0, resolvedAt set; revision+1 |
| T14 | cancel OPEN and CLAIMED tasks → CANCELLED; reserved−q, available+q; need committed−q; revision+1; freed stock usable in next plan |
| T15 | cancel PICKED_UP / PARTIALLY_RECEIVED / DELIVERED / CANCELLED → `INVALID_TRANSITION`; no changes |
| T16 | patchNeed requested below delivered+committed → `overCommitted: true`, actionable 0; no stock/task writes; existing draft effectively stale (`inputRevision < revision`) |
| T17 | need change after pickup → new revision; draft inputRevision old; in-transit stock excluded from next proposal; picked-up task untouched |
| T18 | two concurrent receiveStock (different requestIds) → one succeeds, one `VERSION_CONFLICT`; retry with fresh version succeeds; totals = sum; conservation holds |
| T19 | repo-level role/ownership matrix: each command with wrong role and cross-shelter actor → `FORBIDDEN`; no writes |
| T24 | conservation property test: seed; run ~200 deterministic pseudo-random steps (seeded RNG) choosing commands, ignoring expected errors; after every step assert conservation + no negative buckets for every stock row and `receivedTotal` unchanged unless a receive succeeded |

- `createNeed` test: create missing need (delete `shelter-c__jacket` first or use fresh pair) → works; duplicate → `INVALID_TRANSITION`; shelter supplying other shelterId → `FORBIDDEN`.
- `createPlan` > 20 bundles → `PLAN_TOO_LARGE` (construct via repeated receives/needs or direct fixture manipulation).
- Views smoke test (`views.ts`): `buildBoard` on seeded campaign → fixture counts, effectiveStatus STALE/DRAFT logic, latest selection.

## Out of scope (do NOT build yet)

- HTTP routing/status mapping, auth tokens, Next.js UI, deployment.
- Async jobs, SQS/Streams, retries beyond the single TransactionConflict retry, idempotency tables.

## Exit checklist

- [ ] `docker compose up -d dynamodb` then `pnpm seed:local` seeds 19 items; `pnpm reset:local` works and deletes only the campaign prefix.
- [ ] `pnpm test:integration` passes all tests above (T01–T19, T24, views smoke).
- [ ] Conservation invariant asserted after every test command.
- [ ] `scripts/*` refuse to run when `APP_ENV=production`.
- [ ] No repository code path logs secrets or whole request bodies; AppErrors only.
- [ ] `pnpm -r typecheck` passes; `pnpm --filter @grace/api build` still succeeds.
- [ ] Committed.
