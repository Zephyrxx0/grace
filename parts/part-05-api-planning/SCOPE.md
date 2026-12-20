# Part 05 — API: Stock, Needs, Plan Generation & Approval

[← Parts index](../README.md) · Prev: [Part 04](../part-04-api-reads/SCOPE.md) · Next: [Part 06](../part-06-api-tasks/SCOPE.md)

## Goal

Wire the coordinator/shelter planning commands over HTTP: receive stock, create/patch needs, generate a plan draft, approve a plan atomically. Every repo capability from Part 03 becomes a tested endpoint with validation, authorization, and the exact response shapes the web app will use.

## Depends on

Part 04 (router, auth, envelope, error mapping), Part 03 commands.

## In scope

### Routes (2 new route files)

`apps/api/src/routes/stock.ts`:

- `POST /v1/stock/receive` — role COORDINATOR
  - Body: `receiveStockRequest` (strict): `{pointId, sku, quantity 1..10000, requestId uuid, reason?}`.
  - Calls `repo.receiveStock(actor, input)`.
  - Response `200`: `{data: {stock: StockView (with pointId/sku? include pointId, sku), movement: MovementView, revision}, meta: {asOf, revision}}`.
  - Errors: 400 `INVALID_INPUT` (qty ≤ 0, non-int, unknown sku/point, bad uuid, unknown field), 403 `FORBIDDEN` (non-coordinator), 404 `NOT_FOUND` (unknown point), 409 `DUPLICATE_REQUEST`, 409 `VERSION_CONFLICT`.

`apps/api/src/routes/needs.ts`:

- `POST /v1/needs` — roles COORDINATOR, SHELTER
  - Body: `createNeedRequest` (strict): `{shelterId?, sku, requested 0..10000, urgent?}` (default urgent false).
  - SHELTER: `shelterId` is taken from `actor.shelterId`; if body includes a different `shelterId` → 403 `FORBIDDEN`.
  - COORDINATOR: `shelterId` required → missing → 400 `INVALID_INPUT`.
  - Calls `repo.createNeed(actor, {...input, shelterId: resolved})`.
  - Response `201`: `{data: {need: NeedView, actionable, overCommitted, revision}, meta: {asOf, revision}}`.
  - Errors: 400, 403, 404 (unknown shelter), 409 `INVALID_TRANSITION` (already exists).
- `PATCH /v1/needs/:needId` — roles COORDINATOR, SHELTER
  - Path param `needId = "<shelterId>__<sku>"` (validate format: two non-empty parts; unknown format → 400 `INVALID_INPUT`).
  - Body: `patchNeedRequest` (strict): `{requested?, urgent?, expectedVersion}` with at least one of requested/urgent.
  - SHELTER: repo enforces own shelter (403 on mismatch, checked before existence lookup in repo).
  - Calls `repo.patchNeed(actor, needId, input)`.
  - Response `200`: `{data: {need: NeedView, actionable, overCommitted, revision, impact: {previousActionable, newActionable, lockedCommitted, note}}, meta: {asOf, revision}}`.
  - Errors: 400, 403, 404, 409 `VERSION_CONFLICT`.

`apps/api/src/routes/plans.ts`:

- `POST /v1/plans` — role COORDINATOR
  - Body: optional `{}` or `{sku}` (`generatePlanRequest`). Empty body allowed → treat as `{}`. (If content-length 0 / rawBody empty → default `{}`; if body present must be valid JSON strict object.)
  - Calls `repo.createPlan(actor, {sku})`.
  - Response `201`: `{data: PlanView, meta: {asOf, revision: currentRevision}}`. Note: plan is stored with `inputRevision = currentRevision`; meta revision returned is the current one read during generation. If revision changes right after, plan is stale on next read.
  - Errors: 400 `INVALID_INPUT` (unknown sku, unknown key), 403, 422 `PLAN_TOO_LARGE`.
- `POST /v1/plans/:planId/approve` — role COORDINATOR
  - Body: `approvePlanRequest` (strict): `{expectedRevision int ≥ 1}`.
  - Calls `repo.approvePlan(actor, planId, input)`.
  - Response `200`: `{data: {plan: PlanView, taskIds: string[], tasks: TaskView[], revision, summary: {tasksCreated, stockUpdates, needUpdates}}, meta: {asOf, revision}}`.
  - Errors: 400, 403, 404, 409 `STALE_PLAN` (details `{currentRevision}`), 409 `INVALID_TRANSITION` (already approved), 409 `INSUFFICIENT_STOCK`, 422 `EMPTY_PLAN`, 422 `PLAN_TOO_LARGE`.

### Files

```text
apps/api/src/routes/stock.ts
apps/api/src/routes/needs.ts
apps/api/src/routes/plans.ts
apps/api/src/router.ts          # register new routes
tests/integration/api-planning.test.ts   # HTTP-level (handleHttp) with DynamoDB Local
```

- Route handlers stay thin: parse body with Zod, resolve actor-supplied fields, call repo, shape response envelope. No DynamoDB expressions in routes.

### Decisions to hold consistent

- **Validation first, then authz?** Token auth happens in `handleHttp` before the handler. Role check in handler via `requireRole`, then body validation, then repo. Wrong role + invalid body → 403 (role first). Tests assert both orders for at least one case.
- **SHELTER on `POST /v1/needs` with mismatched shelterId:** 403 `FORBIDDEN` even if the body otherwise invalid? Validate schema first (unknown fields → 400), then ownership → 403. Keep it simple: schema parse → role/ownership → repo.
- **Unknown `sku`:** `INVALID_INPUT`. Allowed values from `SKUS` (`blanket`, `jacket`).
- **Unknown `pointId`:** repo returns `NOT_FOUND`.
- **`impact.lockedCommitted`** = current `committed` (unchanged by need edits); `note` = "In-transit/reserved stock is unchanged."
- **Revision in response:** always the new revision after the mutation; `meta.revision` equals it.
- **Plan view time fields:** `createdAt` from server clock; `createdBy` is persona id (e.g. `coordinator`). DTO `movement.actorName` resolves via PERSONAS (fallback to actorId).
- **`since` not needed:** no extra endpoints.

## Tests (`tests/integration/api-planning.test.ts`)

All via `handleHttp` with a seeded `grace-test` table; helper to sign in as each persona and get a token.

| Case | Expected |
|---|---|
| T01 HTTP receive 20 north blankets as coordinator | 200; stock available 100, receivedTotal 100; movement RECEIVE_STOCK; revision 2; board reflects it |
| receive as volunteer/shelter | 403; no write |
| receive qty 0, negative, 1.5, bad uuid, extra field, unknown sku | 400 `INVALID_INPUT` |
| same `requestId` twice | second 409 `DUPLICATE_REQUEST`; stock unchanged |
| T02 HTTP generate (all SKUs) → approve | 201 draft with 6 bundles, 24 km, explanations; approve 200 with taskIds length 6, revision 2; board: 6 OPEN tasks, stocks reserved 80/40 blankets and 18/12 jackets, needs committed 40/40/40 + 15/15 |
| generate with `{sku:'blanket'}` | 201 with 3 bundles; plan.scope `{sku:'blanket'}`; jackets untouched |
| generate with `{sku:'nope'}` or unknown field | 400 |
| T03 two concurrent approvals (same plan, same expectedRevision) | one 200, one 409 (`STALE_PLAN` or `INVALID_TRANSITION` — whichever classifier returns); task count 3 (blanket-only plan) not 6; conservation holds |
| approve non-existent plan | 404 |
| approve with wrong expectedRevision | 409 `STALE_PLAN` with `details.currentRevision` |
| approve already approved plan | 409 `INVALID_TRANSITION` |
| approve plan with zero bundles (e.g., no stock: drain via receive? simpler: generate after all stock reserved from first approval → second draft empty) | 422 `EMPTY_PLAN` |
| T04 generate → `PATCH` need → approve old draft | 409 `STALE_PLAN`; no tasks/stock changes |
| T05 generate → `POST /stock/receive` → approve old draft | 409 `STALE_PLAN`; the receipt remains applied |
| T16 shelter PATCH requested below delivered+committed (after approval: request 30 when committed 40) | 200 with `overCommitted:true`, `actionable:0`; `impact.newActionable 0`; no stock/task change; existing draft stale |
| PATCH need unknown field / empty patch / bad version type | 400 |
| PATCH need as shelter-a on `shelter-b__blanket` | 403 `FORBIDDEN` |
| PATCH need as coordinator on any need | 200 |
| POST `/needs` existing pair | 409 `INVALID_TRANSITION` |
| POST `/needs` as shelter-b with `shelterId:'shelter-a'` | 403 |
| POST `/needs` new pair (delete `shelter-c__jacket` first via repo or choose missing) | 201; actionable = requested |
| PATCH need expectedVersion stale | 409 `VERSION_CONFLICT` |
| All three planning routes with volunteer token | 403 |
| `POST /v1/plans` with empty body | 201 (all SKUs) |

Add a smoke assertion that `assertConservation` holds after each successful mutating test.

## Out of scope (do NOT build yet)

- Task endpoints (claim/pickup/receive/cancel/resolve) — Part 06.
- Web UI (Part 07+), CORS changes, deployment.
- Auto-regeneration, background jobs, strategy selection.

## Exit checklist

- [ ] All cases above pass via `pnpm test:integration`.
- [ ] `POST /v1/plans` never mutates stock/needs/revision (verified by test comparing board before/after draft generation).
- [ ] Concurrent approvals: exactly one commits; failure leaves zero task/stock/need/movement writes beyond the winning transaction (verified by counts).
- [ ] `pnpm -r typecheck` and `pnpm --filter @grace/api build` succeed.
- [ ] `pnpm dev:api` + curl can run: receive stock → patch need → generate → approve.
- [ ] Committed.
