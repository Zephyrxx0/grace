# Grace — API Specification (MVP)

[← README](README.md) · v2.0 MVP

## 1. Transport and conventions

- Base path `/v1`; JSON UTF-8; HTTPS.
- API Gateway HTTP API → single Lambda; CORS allows only configured `ALLOWED_ORIGIN` with methods `GET, POST, PATCH, OPTIONS` and headers `Content-Type, Authorization`.
- Private routes require `Authorization: Bearer <demo-session-token>` signed by the API Lambda. Auth failures return `401 UNAUTHENTICATED`; wrong role/ownership returns `403 FORBIDDEN` (do not leak existence of other shelters' data; generic not-found is fine too).
- Actor identity, role and `shelterId` come from the verified token only. Request bodies/query params never select a role or another shelter except coordinator commands that explicitly accept `shelterId` for assisted need entry.
- Quantities are non-negative integers. Timestamps are UTC ISO-8601 strings. Unknown body fields are rejected (`400 INVALID_INPUT`).
- No persisted HTTP idempotency-key framework. Duplicate safety comes from conditional state transitions (claim, approve, pickup, cancel, resolve) and from required client `requestId` UUIDs on stock receipt and task receipt (`409 DUPLICATE_REQUEST` on reuse). UI disables buttons while a request is pending and refetches on conflicts.
- Success envelope:

```json
{"data": {...}, "meta": {"asOf": "2026-12-20T10:00:00.000Z", "revision": 1}}
```

- Error envelope:

```json
{"error": {"code": "STALE_PLAN", "message": "Planning inputs changed. Generate a new proposal.", "details": {"currentRevision": 2}}}
```

### Error codes

| HTTP | Code | When |
|---|---|---|
| 400 | `INVALID_INPUT` | Zod validation fail, unknown fields, bad UUID |
| 401 | `UNAUTHENTICATED` | Missing/invalid/expired token |
| 403 | `FORBIDDEN` | Wrong role, shelter editing another shelter/receiving another shelter's task |
| 404 | `NOT_FOUND` | Unknown plan/task/need/route |
| 409 | `STALE_PLAN` | Approve with revision mismatch / stale plan (details.currentRevision) |
| 409 | `TASK_ALREADY_CLAIMED` | Claim on non-OPEN task (task state/details included) |
| 409 | `INVALID_TRANSITION` | Action illegal for current task/plan/need state |
| 409 | `VERSION_CONFLICT` | `expectedVersion` no longer matches |
| 409 | `INSUFFICIENT_STOCK` | Approval/task guard fails on balances (transaction rolled back) |
| 409 | `DUPLICATE_REQUEST` | `requestId` already used for receipt/receive |
| 409 | `OVER_COMMITTED` | (only if a guard rejects; reads normally just flag it) |
| 422 | `PLAN_TOO_LARGE` | Proposal would exceed 20 bundles/transaction bounds |
| 422 | `EMPTY_PLAN` | Approve a plan with no transfers |
| 500 | `INTERNAL_ERROR` | Unexpected; no sensitive detail |

Messages are safe, human-readable; details contain only safe IDs/numbers (never tokens or addresses).

## 2. Auth (demo personas)

### `GET /v1/session/personas` (public, demo mode only)

Returns seeded personas for the sign-in screen. Hidden/404 when `DEMO_MODE=false`.

```json
{"data":[{"personaId":"coordinator","displayName":"Maya (Coordinator)","role":"COORDINATOR","shelterId":null},
         {"personaId":"shelter-a-op","displayName":"Oak Shelter Operator","role":"SHELTER","shelterId":"shelter-a"},
         {"personaId":"shelter-b-op","displayName":"Maple Shelter Operator","role":"SHELTER","shelterId":"shelter-b"},
         {"personaId":"shelter-c-op","displayName":"Pine Shelter Operator","role":"SHELTER","shelterId":"shelter-c"},
         {"personaId":"vol-1","displayName":"Ravi (Volunteer)","role":"VOLUNTEER","shelterId":null},
         {"personaId":"vol-2","displayName":"Sam (Volunteer)","role":"VOLUNTEER","shelterId":null}]}
```

### `POST /v1/session`

Body `{"personaId":"coordinator"}`. Server looks up known persona, returns signed token (HMAC) and public profile. Token payload: `{sub, role, displayName, shelterId?, iat, exp}`; expiry 8h.

```json
{"data":{"token":"<signed>","persona":{"personaId":"coordinator","role":"COORDINATOR","displayName":"Maya (Coordinator)","shelterId":null}}}
```

### `POST /v1/session/logout`

Stateless; returns `204`. Client clears token. (Token remains valid until expiry; acceptable for synthetic demo. If time permits, rotate secret to invalidate.)

### `GET /v1/health` (public)

`200 {"data":{"status":"ok","demoMode":true}}`; no config/secrets.

## 3. Read endpoints

### `GET /v1/board` — coordinator only

Returns full campaign board. Example (abridged):

```json
{
  "data": {
    "campaign": {"id":"winter-demo","name":"Winter Blanket Run","state":"ACTIVE","revision":1,"bundleCapacity":60,"asOf":"..."},
    "points": [{"pointId":"point-north","name":"North Depot","order":1,
                "stock":[{"sku":"blanket","available":80,"reserved":0,"inTransit":0,"delivered":0,"lost":0,"receivedTotal":80,"version":1}, ...]}],
    "shelters": [{"shelterId":"shelter-a","name":"Oak Shelter","order":1,
                  "needs":[{"needId":"shelter-a__blanket","sku":"blanket","requested":100,"delivered":0,"committed":0,"actionable":100,"urgent":false,"overCommitted":false,"version":1,"updatedAt":"..."}]}],
    "summaryBySku": [{"sku":"blanket","available":120,"reserved":0,"inTransit":0,"delivered":0,"lost":0,
                      "requested":300,"committed":0,"actionable":300,"urgentActionable":0,
                      "minCoveragePermille":0}],
    "plans": {
      "latestDraft": { /* Plan object if exists, with effectiveStatus DRAFT|STALE */ },
      "latestApproved": { /* Plan object or null */ }
    },
    "tasks": [ /* all non-historical tasks sorted newest first; see task shape */ ],
    "activity": [ /* recent movements, default 50 */ ]
  },
  "meta": {"asOf":"...","revision":1}
}
```

- Plan object shape: `{planId, policy, status: "DRAFT"|"APPROVED", effectiveStatus: "DRAFT"|"STALE"|"APPROVED", inputRevision, scope, skus, transfers, bundles, perShelter, metricsBySku, warnings, createdAt, createdBy, approvedAt?, approvedBy?, version}` (per-shelter explanation strings are in `perShelter[].explanation`; there is no separate top-level `explanation`). `metricsBySku` includes proposal metrics when DRAFT; approved plans keep their original proposal snapshot and are labeled as proposed metrics.
- Task shape: `{taskId, planId, index, pointId, pointName, shelterId, shelterName, sku, quantity, state, claimedBy?, claimedByName?, claimedAt?, pickedUpAt?, receivedQty, unresolvedQty, remainingExpected?, receivedAt?, cancelledAt?, cancelledBy?, cancelReason?, resolvedAt?, version, updatedAt}`. `claimedByName` resolved from seeded personas (or null).
- `summaryBySku[]` shape: `{sku, available, reserved, inTransit, delivered, lost, requested, committed, actionable, urgentActionable, minCoveragePermille}`.

### `GET /v1/shelter` — shelter role only

Returns the session shelter's own data, never peer shelters/stock internals:
- `shelter`, own `needs` with computed `actionable`/`overCommitted`.
- own incoming tasks (`shelterId = session.shelterId`) with source point name, quantity, state, timestamps, received/unresolved.
- own `explanation`: latest plan's `perShelter` rows for this shelter (plus plan inputRevision/staleness) and live unmet numbers; no other shelters' rows, no other shelters' names/requests.
- campaign `revision`, `asOf`.
- Optional `activity` limited to own task events, no other shelters.

### `GET /v1/volunteer/tasks` — volunteer role only

Returns `{open: Task[], mine: Task[]}`: OPEN tasks for all (with point/shelter names, sku, quantity), and tasks with `claimedBy = session.sub` (CLAIMED/PICKED_UP/partial/history is okay to include for own; never other volunteers' identities beyond "claimed" state). Plus `revision`/`asOf`.

### `GET /v1/activity?limit=50` — coordinator only

Recent movements sorted descending by occurredAt; includes `movementId, type, pointId, shelterId?, taskId?, planId?, sku, quantity, bucketDeltas, actorRole, actorName, occurredAt, note?`. No secrets.

## 4. Command endpoints

### `POST /v1/stock/receive` — coordinator

Request:

```json
{"pointId":"point-north","sku":"blanket","quantity":20,"requestId":"4f2c1b2e-8d7a-4e10-9f4c-6a3f0a9b8c11","reason":"Donation drop-off"}
```

Response data: `{stock: {...}, movement: {...}, revision: 2}`. Errors: 400 (qty ≤ 0 / unknown SKU or point), 409 `DUPLICATE_REQUEST` (requestId reused), 409 `VERSION_CONFLICT`, 404.

### `POST /v1/needs` — coordinator or shelter (own only)

Create a need row that does not exist. Body: `{shelterId?, sku, requested ≥ 0, urgent?}`. For shelter role, `shelterId` is ignored/must match token; coordinator must supply it. Condition `attribute_not_exists`. Response `{need, actionable, overCommitted, revision}`. 409 if exists (use PATCH).

### `PATCH /v1/needs/{needId}` — shelter (own) or coordinator

`needId = "<shelterId>__<sku>"`. Body at least one of `requested`, `urgent` plus `expectedVersion`:

```json
{"requested":130,"urgent":true,"expectedVersion":1}
```

Response data:

```json
{"need":{"needId":"shelter-c__blanket","shelterId":"shelter-c","sku":"blanket","requested":130,"delivered":0,"committed":40,"actionable":90,"urgent":true,"overCommitted":false,"version":2},
 "revision":3,
 "impact":{"previousActionable":60,"newActionable":90,"lockedCommitted":40,"note":"In-transit/reserved stock is unchanged."}}
```

When `requested < delivered + committed`, `overCommitted=true` and `actionable=0`; response message tells the operator to contact the coordinator; no auto-cancel. Does not change stock/tasks. Old DRAFT plan becomes stale (derived).

### `POST /v1/plans` — coordinator

Generate a DRAFT proposal for current state. Body optional `{"sku":"blanket"}` (omit = all SKUs). No stock/need writes.

Response data: plan object (§3) with `effectiveStatus:"DRAFT"`, `inputRevision`, `skus`, transfers, bundles, perShelter (each with its `explanation`), metricsBySku, warnings. `201`. Errors: `422 PLAN_TOO_LARGE` if >20 bundles. If revision changes during/after generation, returned plan may immediately be stale; client checks against current revision.

### `POST /v1/plans/{planId}/approve` — coordinator

Body: `{"expectedRevision": 1}`.

Response data:

```json
{"plan":{"planId":"plan-01H...","status":"APPROVED","version":2,"approvedAt":"..."},
 "revision":2,
 "taskIds":["task-plan-...-01","task-plan-...-02"],
 "summary":{"tasksCreated":2,"stockUpdates":3,"needUpdates":2}}
```

Errors: `409 STALE_PLAN` (details.currentRevision) when revision changed; `409 INVALID_TRANSITION` if already approved; `409 INSUFFICIENT_STOCK` when guards fail; `422 EMPTY_PLAN`; `404`.

### `POST /v1/tasks/{taskId}/claim` — volunteer

Body: `{"expectedVersion":1}`. Response `{task: {...CLAIMED...}, revision}`. Errors: `409 TASK_ALREADY_CLAIMED` (include current task state `OPEN:false`, claimedBy display name or state), `409 VERSION_CONFLICT`, `409 INVALID_TRANSITION`, `403` if not volunteer.

### `POST /v1/tasks/{taskId}/pickup` — claiming volunteer only

Body: `{"expectedVersion":2}`. Response `{task: {...PICKED_UP...}, stock, revision}`. Errors: `403` if not `claimedBy`, `409 INVALID_TRANSITION` if not CLAIMED, `409 VERSION_CONFLICT`.

### `POST /v1/tasks/{taskId}/receive` — destination shelter operator or coordinator

Body:

```json
{"receivedQuantity":35,"remainingExpected":false,"expectedVersion":3,"requestId":"8a1e...-uuid","note":"5 not in the van"}
```

Response data:

```json
{"task":{"taskId":"...","state":"PARTIALLY_RECEIVED","quantity":40,"receivedQty":35,"unresolvedQty":5,"remainingExpected":false,"version":4},
 "need":{"needId":"shelter-a__blanket","requested":100,"delivered":35,"committed":0,"actionable":65,"overCommitted":false,"version":3},
 "stock":{"pointId":"point-north","sku":"blanket","available":0,"reserved":0,"inTransit":5,"delivered":35,"lost":0,"receivedTotal":40,"version":4},
 "revision":6}
```

Always returns `task`, `need`, `stock` (the source point/sku `StockRowView` scoped to this task, for both coordinator and shelter roles), and `revision`. The stock row is synthetic and not sensitive; the shelter UI simply does not render global stock.

Errors: 400 qty out of range; `409 INVALID_TRANSITION` (already delivered/remainingExpected=false); `409 DUPLICATE_REQUEST`; `409 VERSION_CONFLICT`; `403` other shelter/role.

### `POST /v1/tasks/{taskId}/cancel` — coordinator

Body: `{"expectedVersion":2,"reason":"Need reduced mid-route; not yet picked up"}`. Response `{task: {...CANCELLED...}, stock, need, revision}`. Errors: `409 INVALID_TRANSITION` if task already picked up/delivered/cancelled; `409 VERSION_CONFLICT`.

### `POST /v1/tasks/{taskId}/resolve` — coordinator

Body: `{"outcome":"RETURNED","expectedVersion":4}` where outcome ∈ `RETURNED|LOST|DELIVERED`. Resolves the whole `unresolvedQty`. Response `{task: {...unresolvedQty:0, resolvedAt...}, stock, need, revision}`. Errors: `409 INVALID_TRANSITION` if no unresolved custody; `409 VERSION_CONFLICT`.

## 5. Request/response examples for finish states

- Partial receipt with remainder expected (`remainingExpected:true`): need `delivered` += r, `committed` -= r only; task `PARTIALLY_RECEIVED`, `unresolvedQty` = remaining, `remainingExpected:true`; stock `inTransit` still holds remainder. A later receive call can record the rest with a new `requestId`.
- Resolve `DELIVERED`: stock `inTransit -= q`, `delivered += q`; need `delivered += q`; `committed` unchanged; task `unresolvedQty=0`, `resolvedAt`.
- Resolve `RETURNED`: stock `inTransit -= q`, `available += q`; need unchanged; revision bumps so stale drafts stay stale; new plan may reallocate the returned stock.
- Resolve `LOST`: stock `inTransit -= q`, `lost += q`; need unchanged.

## 6. Authorization summary

| Endpoint | Coordinator | Shelter (own) | Volunteer |
|---|---|---|---|
| `GET /board`, `/activity` | ✓ | — | — |
| `GET /shelter` | — (use board) | ✓ own only | — |
| `GET /volunteer/tasks` | — | — | ✓ |
| `POST /stock/receive` | ✓ | — | — |
| `POST /needs` | ✓ any shelter | ✓ own only | — |
| `PATCH /needs/{id}` | ✓ any | ✓ own only | — |
| `POST /plans`, `/plans/{id}/approve` | ✓ | — | — |
| `POST /tasks/{id}/claim` | — | — | ✓ |
| `POST /tasks/{id}/pickup` | — | — | ✓ own claimed only |
| `POST /tasks/{id}/receive` | ✓ | ✓ own shelter task | — |
| `POST /tasks/{id}/cancel`, `/resolve` | ✓ | — | — |

Server verifies token signature/expiry and role on every route; UI hiding alone is never security.
