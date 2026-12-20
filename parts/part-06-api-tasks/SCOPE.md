# Part 06 — API: Task Lifecycle

[← Parts index](../README.md) · Prev: [Part 05](../part-05-api-planning/SCOPE.md) · Next: [Part 07](../part-07-web-core/SCOPE.md)

## Goal

Expose claim, pickup, receive (full/partial/unresolved), pre-pickup cancel, and unresolved-custody resolution over HTTP. At the end of this part the **entire backend demo sequence works with curl** against DynamoDB Local — the web parts only have to call it.

## Depends on

Part 05 (API planning), Part 03 commands (`claimTask`, `pickupTask`, `receiveTask`, `cancelTask`, `resolveTask`).

## In scope

### Route file: `apps/api/src/routes/tasks.ts`

| Route | Role | Body (`strict`) | Response `data` |
|---|---|---|---|
| `POST /v1/tasks/:taskId/claim` | VOLUNTEER | `{expectedVersion}` | `{task, revision}` |
| `POST /v1/tasks/:taskId/pickup` | VOLUNTEER | `{expectedVersion}` | `{task, stock, revision}` |
| `POST /v1/tasks/:taskId/receive` | SHELTER (own shelter) or COORDINATOR | `{receivedQuantity, remainingExpected, expectedVersion, requestId, note?}` | `{task, need, stock, revision}` |
| `POST /v1/tasks/:taskId/cancel` | COORDINATOR | `{expectedVersion, reason}` | `{task, stock, need, revision}` |
| `POST /v1/tasks/:taskId/resolve` | COORDINATOR | `{outcome, expectedVersion}` | `{task, stock, need, revision}` |

- `claim`/`pickup`: `revision` = current campaign revision (unchanged by claim; bumped by pickup).
- `receive`: `task` is the updated `TaskView`; `need` is the destination need `NeedView`; `stock` is the source point/sku `StockRowView` (include `pointId`, `sku`). Even for SHELTER role return the stock row scoped to this task (synthetic, not sensitive; the web shelter UI simply doesn't render global stock).
- Envelope `meta.revision` = new revision for mutating commands; for `claim` = current revision.
- Error responses: standard mapping via `AppError` codes:
  - `403 FORBIDDEN`: wrong role; pickup by non-claimant; shelter receiving another shelter's task.
  - `404 NOT_FOUND`: unknown task.
  - `409 TASK_ALREADY_CLAIMED` (details `{state, claimedByName?}`): claim on a task already claimed/picked up/partial/delivered.
  - `409 INVALID_TRANSITION`: claim on CANCELLED; pickup on non-CLAIMED; receive on DELIVERED or partial with `remainingExpected=false` or other non-receivable state; cancel on PICKED_UP/PARTIALLY_RECEIVED/DELIVERED/CANCELLED; resolve when not partial-unresolved (`unresolvedQty=0` or `remainingExpected!==false`).
  - `409 VERSION_CONFLICT`: `expectedVersion` stale while state still permits the action.
  - `409 DUPLICATE_REQUEST`: `requestId` reused for this task's receipt.
  - `400 INVALID_INPUT`: body validation (negative/float qty, qty > outstanding is validated by repo as `INVALID_INPUT` too, unknown outcome, unknown fields, bad uuid).
- Request body `receivedQuantity` may be `0` (schema allows int ≥ 0; repo validates `≤ outstanding`). `remainingExpected` required boolean. `note` optional ≤ 200 chars.
- `resolve` outcome ∈ `RETURNED | LOST | DELIVERED`.
- `reason` for cancel: non-empty string 1..200.

### Files

```text
apps/api/src/routes/tasks.ts
apps/api/src/router.ts                       # register routes
tests/integration/api-tasks.test.ts          # HTTP-level task lifecycle + full backend sequence
```

### Authorization ownership (double-checked in repo)

- `receive`: SHELTER must equal `task.shelterId`; route can rely on repo (`FORBIDDEN` before state checks). COORDINATOR may receive for any.
- `pickup`: only the volunteer whose `sub === task.claimedBy`; repo returns `FORBIDDEN` otherwise (check before state checks so a non-claimant can't learn the state? Either way is fine; prefer ownership first).
- Coordinator cannot claim/pickup (role check → 403).

## Tests (`tests/integration/api-tasks.test.ts`)

Seed `grace-test`, sign in tokens for coordinator, vol-1, vol-2, shelter-a/b/c; approve a blanket plan to get 3 tasks: `task-...-01` north→Oak 40, `-02` south→Maple 40, `-03` north→Pine 40. (Task IDs come from the approve response.)

| Case | Expected |
|---|---|
| T06 two concurrent claims on task 1 by vol-1 and vol-2 (`Promise.allSettled`) | exactly one 200 with `state:'CLAIMED'`; other 409 `TASK_ALREADY_CLAIMED` with `details.state`; stock unchanged; revision unchanged |
| claim task 1 again by winner | 409 `TASK_ALREADY_CLAIMED` |
| claim as coordinator or shelter | 403 |
| T07 winner pickup task 1 | 200 `PICKED_UP`; source north reserved 80→40, inTransit 0→40; need unchanged (committed 40); revision +1; board activity has `PICKUP` |
| pickup by the other volunteer | 409 (winner is other) → `FORBIDDEN` per ownership rule: assert 403 |
| double pickup by winner | 409 `INVALID_TRANSITION` |
| T08 coordinator pickup | 403 |
| T09 shelter-b tries to receive task 1 (Oak's) | 403 |
| T09 shelter-a receives task 1: `receivedQuantity:35, remainingExpected:false` | 200; task `PARTIALLY_RECEIVED` receivedQty 35 unresolvedQty 5 remainingExpected false; stock north inTransit 5 delivered 35; need Oak blanket delivered 35 committed 0 actionable 65; revision +1 |
| T11 resend same requestId | 409 `DUPLICATE_REQUEST`; no changes |
| second receive on task 1 after `remainingExpected:false` | 409 `INVALID_TRANSITION` |
| T13 resolve task 1 with `RETURNED` | 200; task unresolvedQty 0 resolvedAt set (state stays PARTIALLY_RECEIVED); stock inTransit 5→0, available 0→5; need unchanged delivered 35; revision +1 |
| resolve again | 409 `INVALID_TRANSITION` |
| resolve with outcome `LOST` on a fresh partial | stock inTransit −5, lost +5; need unchanged |
| resolve with outcome `DELIVERED` on a fresh partial | stock inTransit −5, delivered +5; need delivered +5 |
| T14 cancel OPEN task 2 by coordinator (reason) | 200 CANCELLED; stock south reserved 40→0, available 0→40; need Maple committed 40→0; revision +1; board shows freed stock; next `POST /v1/plans` proposes from available only |
| T14b cancel CLAIMED task (before pickup) | 200; same stock/need effects; task CANCELLED |
| T15 cancel PICKED_UP / PARTIALLY_RECEIVED / DELIVERED / CANCELLED | 409 `INVALID_TRANSITION`; no writes |
| cancel as volunteer/shelter | 403 |
| T10 fresh task: pickup → receive `{receivedQuantity:35, remainingExpected:true}` | need committed reduced by 35 only (5 stays committed); task partial flag true; stock inTransit 5; then receive `{receivedQuantity:5, remainingExpected:true}` → DELIVERED, unresolved 0, need committed 0, delivered 40, stock delivered 40 |
| T12 pickup → receive `{receivedQuantity:40, remainingExpected:true}` | DELIVERED; unresolved 0; need committed 0 delivered 40; inTransit 0 |
| receive `receivedQuantity:41` on 40 task | 400 `INVALID_INPUT`; no writes |
| receive as coordinator | 200 (allowed) |
| unknown task id on every route | 404 |
| stale expectedVersion on claim/pickup/cancel/resolve/receive | 409 `VERSION_CONFLICT` (when still legal) or state-classified error; assert the expected code per state |
| invalid outcome / missing fields / extra field | 400 `INVALID_INPUT` |

### Full backend sequence test (one test, end-to-end through HTTP)

Fixture → generate all-SKU plan → approve (rev 2) → vol-1 claims Oak blanket, picks up → vol-2 claims Maple blanket, picks up → Pine shelter PATCH need `{requested:130, urgent:true}` (rev 3; Oak/Maple picked-up tasks untouched) → coordinator cancels the remaining pre-pickup Pine bundle? (Pine task from first plan is OPEN, its stock north reserved; cancel it → rev 4, north available 40) → generate revised plan (input rev 4): available north 40 + south? let's rely on computed proposal, assert Pine gets available stock, picked-up stock never proposed → approve revised plan (rev 5) → Oak shelter receives 35 of 40 with `remainingExpected:false` (rev 6): delivered 35, committed 0, unresolved 5, actionable 65 → coordinator resolves 5 as RETURNED (rev 7). Assert after **every** step: `assertConservation`, buckets non-negative, no task double-claimed, no movement count anomalies; final board matches expected numbers computed from the assertions above (not hardcoded prose).

## Out of scope (do NOT build yet)

- Web UI, deployment, notifications, extra endpoints (no task list endpoint beyond `/v1/volunteer/tasks` and `/v1/board`).
- Partial resolution of unresolved custody (resolve resolves the whole `unresolvedQty`).
- Forced delivery or quantity editing on tasks.

## Exit checklist

- [ ] All cases above pass via `pnpm test:integration`.
- [ ] Full backend sequence test passes with conservation checked every step.
- [ ] `pnpm dev:api` + curl can execute the whole sequence (claim race via two parallel curl calls).
- [ ] `pnpm -r typecheck` and `pnpm --filter @grace/api build` succeed; `sam validate --lint` passes.
- [ ] Committed. Backend is now feature-complete for the MVP.

## Handoff to Parts 07–09

- All endpoints in [API_SPECIFICATION](../../docs/API_SPECIFICATION.md) are live locally at `http://localhost:4000` with envelopes and error codes as documented.
- `GET /v1/board` returns everything the coordinator board needs; `GET /v1/shelter` and `GET /v1/volunteer/tasks` drive the mobile views.
