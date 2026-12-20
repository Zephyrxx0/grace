# Part 05 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Stock route (`routes/stock.ts`)

```ts
export function stockRoutes(repo: Repository): Route[] { ... }
```

Handler `receiveStock`:

1. `requireRole(actor, 'COORDINATOR')`.
2. `const input = parseBody(req.rawBody, receiveStockRequest)`.
3. Check `SKUS.includes(input.sku)` → else `INVALID_INPUT('Unknown SKU')`.
4. `const result = await repo.receiveStock(actor, input)` (repo validates point existence → `NOT_FOUND`).
5. Return `ok({stock: toStockView(result.stock), movement: result.movement, revision: result.revision}, {revision: result.revision})`.

- `toStockView`: include `pointId`, `sku`, `available`, `reserved`, `inTransit`, `delivered`, `lost`, `receivedTotal`, `version`. (Contracts `StockView` lives inside a point currently; define a separate `StockRowView` with pointId/sku for command responses.)

## Step 2 — Needs routes (`routes/needs.ts`)

`createNeed`:

1. Parse body first (`createNeedRequest`) so unknown fields → 400 regardless of role? Role check first for clean 403 semantics; choose: `requireRole(actor, 'COORDINATOR', 'SHELTER')` → parse → resolve shelter:
   ```ts
   let shelterId: string;
   if (actor.role === 'SHELTER') {
     if (input.shelterId !== undefined && input.shelterId !== actor.shelterId) throw new AppError('FORBIDDEN', 'Cannot create needs for another shelter');
     shelterId = actor.shelterId!;
   } else {
     if (!input.shelterId) throw new AppError('INVALID_INPUT', 'shelterId is required');
     shelterId = input.shelterId;
   }
   ```
2. `const res = await repo.createNeed(actor, {shelterId, sku: input.sku, requested: input.requested, urgent: input.urgent ?? false})`.
3. `json(201, {data: {need: res.need, actionable: res.actionable, overCommitted: res.overCommitted, revision: res.revision}, meta: {asOf, revision: res.revision}})`.

`patchNeed`:

1. `requireRole(actor, 'COORDINATOR', 'SHELTER')`.
2. Parse body `patchNeedRequest`.
3. Validate `needId` param: `split('__')` gives exactly 2 non-empty parts, sku in SKUS → else `INVALID_INPUT`.
4. `if (actor.role === 'SHELTER' && shelterIdFromNeed !== actor.shelterId) throw new AppError('FORBIDDEN', 'Cannot edit another shelter’s need')` (before repo call; repo re-checks).
5. `const res = await repo.patchNeed(actor, needId, input)`.
6. Return `ok({need: res.need, actionable: res.actionable, overCommitted: res.overCommitted, revision: res.revision, impact: res.impact}, {revision: res.revision})`.

Response `need` shape = `NeedView` (needId, shelterId, sku, requested, delivered, committed, actionable, urgent, overCommitted, version, updatedAt).

## Step 3 — Plans routes (`routes/plans.ts`)

`generatePlan`:

1. `requireRole(actor, 'COORDINATOR')`.
2. Body: if `req.rawBody === undefined || req.rawBody.trim() === ''` → `{}`; else `parseBody(req.rawBody, generatePlanRequest)`.
3. If `input.sku !== undefined && !SKUS.includes(input.sku)` → `INVALID_INPUT`.
4. `const plan = await repo.createPlan(actor, {sku: input.sku})`.
5. `const revision = plan.inputRevision` (returned plan carries it; or repo returns `{plan, revision}`).
6. `json(201, {data: planView, meta: {asOf, revision}})` — ensure `planView.effectiveStatus = 'DRAFT'` computed against the snapshot revision used (`inputRevision`); if revision advanced already, the server may still return `DRAFT` as-generated — client compares with current revision. Simplest: repo returns plan with `effectiveStatus` computed at generation time = `'DRAFT'`.

`approvePlan`:

1. `requireRole(actor, 'COORDINATOR')`.
2. `parseBody(req.rawBody, approvePlanRequest)`.
3. `const res = await repo.approvePlan(actor, params.planId, {expectedRevision})`.
4. Return `ok({plan: res.plan, taskIds: res.tasks.map(t => t.taskId), tasks: res.tasks, revision: res.revision, summary: res.summary}, {revision: res.revision})`.

Error mapping already central in `http.ts`: `AppError` codes → statuses; `STALE_PLAN` details pass through (`{currentRevision}`); `PLAN_TOO_LARGE`/`EMPTY_PLAN` → 422.

## Step 4 — Register routes

In `router.ts` (or `routes/index.ts`), assemble the full list in a stable order (literal routes before parametric doesn't matter here since patterns differ by segment count/method; `/v1/plans/:planId/approve` vs `/v1/plans` are distinct). Keep the Part 04 reads and session routes.

## Step 5 — Integration tests (`tests/integration/api-planning.test.ts`)

Reuse the test helper module; add:

```ts
async function call(method, path, opts: {token?: string; body?: unknown}) => {
  const res = await handleHttp({ method, path, query: {}, headers: token ? {authorization: `Bearer ${token}`} : {}, rawBody: body === undefined ? undefined : JSON.stringify(body) }, deps);
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : undefined };
};
async function tokenFor(personaId: string) { const r = await call('POST','/v1/session',{body:{personaId}}); return r.body.data.token as string; }
```

Test flow helpers:

- `resetAndSeed()` before each test (`grace-test`).
- `approveFixtureBlankets(tokens)`: generate with `{sku:'blanket'}` → approve with expectedRevision 1 → returns task IDs.

Write the cases from SCOPE in this order: stock receive (happy + validation + duplicate + role + revision/board), needs (create/patch/roles/ownership/stale/over-committed), plans generate (all, sku filter, validation, no side effects), approve (happy, stale, concurrent `Promise.allSettled` of two identical approve calls, already approved, not found, empty plan after exhausting stock, insufficient? — stock shouldn't change without revision bump; `INSUFFICIENT_STOCK` only reachable if a guard fails; can simulate by direct repo/table tampering if desired, optional).

Concurrency note: DynamoDB Local supports `TransactWriteItems`; two parallel approvals on the same plan: winning transaction updates meta revision 1→2 and plan DRAFT→APPROVED. Loser's pre-checks may pass (both read revision 1), then its transaction fails on conditions; classifier re-reads → sees plan APPROVED → `INVALID_TRANSITION` (or meta revision changed → `STALE_PLAN`). Both are acceptable per test spec; assert `[200, 409]` and single application.

Empty plan case: after approving the all-SKU plan (revision 2), all stock in fixture is reserved; call `POST /v1/plans` → bundles 0 → 201 draft with empty arrays; approve with `expectedRevision: 2` → 422 `EMPTY_PLAN`. (Note: no new stock; needs still actionable for blankets but no available stock.)

## Step 6 — Manual verification & commit

```bash
docker compose up -d dynamodb
pnpm seed:local
pnpm dev:api &
BASE=http://localhost:4000
COORD=$(curl -s -X POST $BASE/v1/session -H 'content-type: application/json' -d '{"personaId":"coordinator"}' | jq -r .data.token)
# receive 20 blankets at north
curl -s -X POST $BASE/v1/stock/receive -H "authorization: Bearer $COORD" -H 'content-type: application/json' \
  -d '{"pointId":"point-north","sku":"blanket","quantity":20,"requestId":"11111111-1111-4111-8111-111111111111","reason":"Drop-off"}'
# generate + approve
PLAN=$(curl -s -X POST $BASE/v1/plans -H "authorization: Bearer $COORD" | jq -r .data.planId)
curl -s -X POST $BASE/v1/plans/$PLAN/approve -H "authorization: Bearer $COORD" -H 'content-type: application/json' -d '{"expectedRevision":2}'
pnpm test:integration
pnpm -r typecheck
pnpm --filter @grace/api build
git add -A && git commit -m "feat(api): stock, needs, plan generation and atomic approval endpoints"
```

## Pitfalls

- **Don't mutate on `POST /v1/plans`:** the draft is the only write; verify revision unchanged in test.
- **`expectedRevision` must equal `plan.inputRevision` AND current `meta.revision`** — otherwise `STALE_PLAN` with `details.currentRevision`.
- **Empty body for plan generation:** treat whitespace/empty as `{}`, but malformed JSON still 400.
- **403 before 404 on shelter ownership:** a shelter asking for another shelter's need gets `FORBIDDEN` (don't reveal existence). Repo does the check before reading the item; route can pre-check from `needId`.
- **Need patch payload:** at least one of `requested`/`urgent`; `expectedVersion` required and int ≥ 1.
- **Plan response:** include `effectiveStatus`; for a freshly generated plan it is `DRAFT` (computed at creation revision).
- **Revision envelope:** command responses set `meta.revision` to the new revision; `POST /v1/plans` sets it to the revision read for the plan.
- **DynamoDB error classification:** already implemented in Part 03; route layer only maps `AppError` — don't reimplement classification in routes.
