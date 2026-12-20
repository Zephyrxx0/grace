# Part 06 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Task routes (`routes/tasks.ts`)

```ts
export function taskRoutes(repo: Repository): Route[] {
  return [
    { method: 'POST', path: ['v1','tasks',':taskId','claim'], handler: claim },
    { method: 'POST', path: ['v1','tasks',':taskId','pickup'], handler: pickup },
    { method: 'POST', path: ['v1','tasks',':taskId','receive'], handler: receive },
    { method: 'POST', path: ['v1','tasks',':taskId','cancel'], handler: cancel },
    { method: 'POST', path: ['v1','tasks',':taskId','resolve'], handler: resolve },
  ];
}
```

Shared helpers inside the file:

```ts
const taskIdOf = (params: Params) => params.taskId; // non-empty
function taskResponse(res: {task: TaskView; stock?: StockRowView; need?: NeedView; revision: number}) { ... }
```

Handlers:

1. **claim** — `requireRole(actor,'VOLUNTEER')`; `parseBody(taskVersionRequest)`; `res = await repo.claimTask(actor, taskId, input)`; return `ok({task: res.task, revision: res.revision}, {revision: res.revision})`. `res.revision` = current campaign revision from the read the repo did (unchanged by claim).
2. **pickup** — `requireRole(actor,'VOLUNTEER')`; parse `taskVersionRequest`; `res = await repo.pickupTask(actor, taskId, input)`; return `ok({task: res.task, stock: toStockRowView(res.stock), revision: res.revision}, {revision: res.revision})`.
3. **receive** — `requireRole(actor,'SHELTER','COORDINATOR')`; parse `receiveTaskRequest`; `res = await repo.receiveTask(actor, taskId, input)`; return `ok({task: res.task, need: res.need, stock: toStockRowView(res.stock), revision: res.revision}, {revision: res.revision})`.
4. **cancel** — `requireRole(actor,'COORDINATOR')`; parse `cancelTaskRequest`; `res = await repo.cancelTask(actor, taskId, input)`; return `ok({task, stock, need, revision}, {revision})`.
5. **resolve** — `requireRole(actor,'COORDINATOR')`; parse `resolveTaskRequest`; `res = await repo.resolveTask(actor, taskId, input)`; return `ok({task, stock, need, revision}, {revision})`.

`toStockRowView(stock)` → `{pointId, sku, available, reserved, inTransit, delivered, lost, receivedTotal, version}` (add this type to contracts as `StockRowView`).

Register `...taskRoutes(repo)` in the router alongside the existing routes.

## Step 2 — Repo tweak check

Before writing routes, confirm from Part 03 that repo throws the exact codes from SCOPE:

- `claimTask`: already-claimed states → `TASK_ALREADY_CLAIMED` with `details.state` and `details.claimedByName` (look up persona display name from PERSONAS; omit if unknown); CANCELLED → `INVALID_TRANSITION`; OPEN with version moved → `VERSION_CONFLICT`.
- `pickupTask`: ownership checked before state → `FORBIDDEN`; non-CLAIMED → `INVALID_TRANSITION`; version stale → `VERSION_CONFLICT`.
- `receiveTask`: ownership (shelter mismatch) → `FORBIDDEN`; missing task → `NOT_FOUND`; `receivedQuantity > outstanding` or `< 0` → `INVALID_INPUT` (repo validates because outstanding needs the task); duplicate requestId → `DUPLICATE_REQUEST`; non-receivable state → `INVALID_TRANSITION`; version stale → `VERSION_CONFLICT`.
- `cancelTask`: state PICKED_UP/PARTIALLY_RECEIVED/DELIVERED/CANCELLED → `INVALID_TRANSITION`.
- `resolveTask`: `unresolvedQty === 0` or `remainingExpected !== false` or state ≠ PARTIALLY_RECEIVED → `INVALID_TRANSITION`.

If any repo path differs, fix it in the repo (and add/adjust the repo integration test) rather than special-casing in routes.

## Step 3 — Integration tests (`tests/integration/api-tasks.test.ts`)

Reuse `call`, `tokenFor`, `resetAndSeed`, `assertConservation` helpers (move them into `tests/integration/helpers.ts` if they live in `api-planning.test.ts`).

Setup helper:

```ts
async function approveBlankets(tokens: Record<string,string>) {
  const gen = await call('POST','/v1/plans',{token: tokens.coordinator, body:{sku:'blanket'}});
  const planId = gen.body.data.planId;
  const app = await call('POST',`/v1/plans/${planId}/approve`,{token: tokens.coordinator, body:{expectedRevision:1}});
  return { planId, taskIds: app.body.data.taskIds as string[] }; // [-01 north→Oak, -02 south→Maple, -03 north→Pine]
}
```

Test groups:

1. **Claim races & ownership** — T06 race with `Promise.allSettled([call(claim, vol1), call(claim, vol2)])`; assert statuses sorted `[200, 409]`, 409 code `TASK_ALREADY_CLAIMED`; snapshot stock before/after equal; revision unchanged. Coordinator/shelter claim → 403. Unknown task → 404.
2. **Pickup** — winner pickup → T07 asserts; other volunteer pickup → 403; double pickup → 409 `INVALID_TRANSITION`; coordinator → 403.
3. **Receive** — T09 (35, false), T10 (35, true then 5, true), T11 duplicate requestId, T12 full 40, out-of-range 41 and negative → 400, wrong shelter → 403, coordinator allowed, already-delivered second receive → 409 `INVALID_TRANSITION`, partial-false second receive → 409 `INVALID_TRANSITION`.
4. **Resolve** — RETURNED, LOST, DELIVERED variants (use separate tasks or reset state by approving fresh plans after receiving stock if needed; simplest: separate tests each with fresh seed + approvals, or use tasks 1/2/3 for the three outcomes: pickup+partial-false each, resolve different outcomes). Resolve again → 409.
5. **Cancel** — OPEN and CLAIMED tasks; PICKED_UP/PARTIALLY_RECEIVED/DELIVERED/CANCELLED → 409 `INVALID_TRANSITION`; volunteer/shelter → 403; missing reason → 400.
6. **State/version conflicts** — after task changes state, replaying old `expectedVersion` gives the state error; if state still legal but version moved (rare; e.g. claim race loser with OPEN? no—claim loser sees CLAIMED → TASK_ALREADY_CLAIMED) — test claim with wrong version on an OPEN task → 409 `VERSION_CONFLICT`.
7. **Full backend sequence** — as described in SCOPE. Write it as a linear async function with numbered steps and an `assertConservation` call after each step; compute expected values from domain helpers (e.g., `actionable(need)`), not from prose. Keep the test readable; this test doubles as executable documentation for the demo.
   - For the revised plan step: after rev 4 (Pine need raised + its pre-pickup bundle cancelled), call generate. Expected: only available stock is proposed; picked-up tasks' stock (inTransit/reserved of picked-up bundles) is excluded; assert `transfers` total equals sum of available stock ≤ available, and no proposed bundle references stock locked by a PICKED_UP task (check stock buckets: after revised approval `available` never goes negative, conservation holds).
   - For Oak receipt: which task is Oak's? At rev 2 Oak blanket = task -01. Cancel the Pine pre-pickup bundle (-03) to demonstrate mid-route lock + cancel. Keep -02 (Maple) picked up by vol-2 to ensure two in-transit bundles lock stock.

## Step 4 — Manual curl smoke (optional but recommended before UI)

```bash
BASE=http://localhost:4000
TOK_COORD=$(...); TOK_V1=$(...); TOK_OAK=$(...)
# after approving a blanket plan:
curl -s -X POST $BASE/v1/tasks/$T1/claim -H "authorization: Bearer $TOK_V1" -H 'content-type: application/json' -d '{"expectedVersion":1}'
curl -s -X POST $BASE/v1/tasks/$T1/pickup -H "authorization: Bearer $TOK_V1" -H 'content-type: application/json' -d '{"expectedVersion":2}'
curl -s -X POST $BASE/v1/tasks/$T1/receive -H "authorization: Bearer $TOK_OAK" -H 'content-type: application/json' \
  -d '{"receivedQuantity":35,"remainingExpected":false,"expectedVersion":3,"requestId":"22222222-2222-4222-8222-222222222222"}'
curl -s -X POST $BASE/v1/tasks/$T1/resolve -H "authorization: Bearer $TOK_COORD" -H 'content-type: application/json' -d '{"outcome":"RETURNED","expectedVersion":4}'
```

Then run `pnpm test:integration`, `pnpm -r typecheck`, `pnpm --filter @grace/api build`, `sam validate --lint --template-file infra/template.yaml`, and commit:

```bash
git add -A && git commit -m "feat(api): task claim, pickup, receipt, cancel and resolve endpoints"
```

## Pitfalls

- **Don't leak other shelters' data:** `receive` by shelter-b on Oak's task returns 403 and no task details in `details`.
- **Error precedence for receive:** ownership → not found → input bounds (`receivedQuantity`, version) → state → transaction. Document the order in code comments; tests assert it.
- **`claim` revision:** claim changes neither stock nor need nor revision; return the current revision read alongside the task.
- **`remainingExpected` in response:** `null` when delivered; `true/false` when partial; omit or null for PICKED_UP tasks (task view field optional/nullable — make it `boolean | null` and always present as null when unset).
- **`receivedQty` vs request `receivedQuantity`:** request field is `receivedQuantity`; stored/view field is `receivedQty`. Don't mix them up in Zod vs DTO.
- **Movement uniqueness:** every resolve outcome uses its own movement id (`move-<taskId>-resolve-<outcome>`); a second resolve with a different outcome must still fail on task state (`unresolvedQty=0`), not create a second movement.
- **Concurrency test flakiness:** DynamoDB Local serializes transactions; if both claims happen to run sequentially the test still yields one 200 + one 409. Assert codes, not timing.
- **Typecheck after adding `StockRowView`:** update contracts exports and any repo return types.
