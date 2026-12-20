# Grace — Architecture (MVP)

[← README](README.md) · v2.0 MVP

## 1. Shape

```text
Browser — Next.js App Router (Amplify Hosting)
   │ HTTPS JSON + Bearer demo session token
   ▼
API Gateway HTTP API
   │
   ▼
Single TypeScript Lambda (API handlers + pure domain functions)
   │ conditional writes / TransactWriteItems
   ▼
One DynamoDB table (on-demand, single-table design)
```

That is the whole MVP. **No** SQS, DynamoDB Streams, EventBridge Scheduler, S3, Cognito, Python worker, containers, ECR, report worker, or finalizer Lambda.

## 2. Components

### Next.js web app (`apps/web`)

- Next.js App Router + TypeScript strict + Tailwind CSS.
- Operational views are client components that call the API and poll; no Next.js route handler writes to DynamoDB.
- Pages: `/` (demo persona sign-in), `/board` (coordinator), `/shelter` (shelter operator), `/tasks` (volunteer). Layout shows active persona, synthetic-demo banner and sign-out.
- Token stored in `sessionStorage` and sent as `Authorization: Bearer <token>`; cleared on sign-out/tab close.
- Polling: refetch on focus and every ~7s on tabs that show other actors' changes (board, shelter, tasks). Stop on hidden tab. Mutations refetch affected data on success or `409`.
- All API calls use a typed fetch client generated/maintained from shared Zod contracts; errors surface code + message from the API envelope.

### API (`apps/api` + `packages/domain` + `packages/contracts`)

- One Lambda behind API Gateway HTTP API; routes dispatch to small command/query handlers.
- `packages/domain` contains pure TypeScript: allocation, state transitions, need/stock math, explanation builders. No AWS/React/Next imports. Unit-tested with Vitest.
- `packages/contracts` owns Zod request/response schemas shared by API and web.
- `apps/api` owns DynamoDB access, transaction recipes, auth token signing/verification, and route wiring.
- Node.js 22 LTS runtime. Lambda timeout ~20s; fixture operations are milliseconds. No async job APIs.

### DynamoDB

- One table, on-demand capacity, AWS-owned encryption.
- All campaign items share `PK = CAMPAIGN#<campaignId>`; different entity types use `SK` prefixes.
- Correctness uses strongly consistent reads (default for `GetItem`/`Query` on base table) and condition expressions; no GSIs in MVP. See [DATA_MODEL.md](DATA_MODEL.md).

## 3. Repository layout

```text
.
├── docs/                     # active product and implementation documentation
├── parts/                    # ordered build scopes and execution plans
├── apps/
│   ├── web/                  # Next.js App Router UI
│   └── api/                  # Lambda handlers, DynamoDB repository, auth
├── packages/
│   ├── domain/               # pure allocator, state machines, math, explanations
│   └── contracts/            # Zod schemas, shared types, fixture types
├── infra/
│   └── template.yaml         # AWS SAM: HTTP API, Lambda, DynamoDB, IAM
├── scripts/
│   ├── seed.ts               # deterministic seed (local/demo only)
│   └── reset.ts              # delete seeded campaign items and re-seed
├── tests/
│   └── integration/          # DynamoDB Local transaction/concurrency tests
├── package.json
├── pnpm-workspace.yaml
└── docker-compose.yml        # optional DynamoDB Local
```

Keep only folders needed for the MVP. Do not add placeholder modules for deferred features.

## 4. Auth model (demo personas)

- Seeded personas: coordinator, shelter operators (one per shelter), volunteers (`vol-1`, `vol-2`).
- `GET /v1/session/personas` returns the public list (demo mode only).
- `POST /v1/session` accepts a `personaId`, looks up the seeded persona server-side, and returns an HMAC-SHA256 signed token: `{sub, role, displayName, shelterId?}` + expiry (e.g., 8h). Signing secret comes from Lambda env (`SESSION_SECRET`, generated at deploy; never in repo/client env).
- Every private request verifies signature + expiry, then loads the persona/role from the token. No request body field can elevate role or change `shelterId`.
- `DEMO_MODE=true` is required to expose persona listing/sign-in. Real auth (Cognito/etc.) is future work behind the same `Actor` interface.
- CORS allows only the configured Amplify origin, methods GET/POST/PATCH/OPTIONS, headers `Content-Type, Authorization`. No cookies/credentials needed.

## 5. Request flows

### Generate proposal (synchronous, read-only)

```text
POST /v1/plans → auth coordinator
  → strong-read campaign meta + points/stock + needs
  → proposeAllocation(state) in pure domain (all SKUs unless sku filter given)
  → store DRAFT plan (inputRevision = meta.revision) via PutItem
  → return plan + explanation
```

No stock/need writes. If a previous DRAFT exists, it remains ignored because only the latest DRAFT for the current revision is shown; older drafts are derived STALE when `inputRevision !== meta.revision`.

### Approve plan (atomic transaction)

```text
POST /v1/plans/{id}/approve → auth coordinator
  → strong-read meta, plan, referenced stock rows and needs
  → validate plan.DRAFT, inputRevision == expectedRevision == meta.revision, balances, actionable needs, action count
  → TransactWriteItems:
       update meta (revision + 1, condition revision)
       update plan (DRAFT → APPROVED, condition DRAFT + inputRevision)
       update stock rows (available -= q, reserved += q, condition version + available >= q)
       update needs (committed += q, condition version + actionable >= q)
       put OPEN tasks (deterministic IDs task-<planId>-<index>)
       put ledger rows (AVAILABLE → RESERVED, one per created task)
  → 200 committed summary or 409 (no writes)
```

### Claim / pickup / receipt / cancel / resolve

- **Claim:** single conditional `UpdateItem` on the task (`state = OPEN AND version = :v` → `CLAIMED`, `claimedBy`, version+1). One winner.
- **Pickup:** transaction updating task (`CLAIMED`, owner, version) → `PICKED_UP`, source stock (`reserved -= q`, `inTransit += q`), campaign revision, ledger. Condition `reserved >= q` and stock version.
- **Receive:** transaction updating task, stock (`inTransit -= r`, `delivered += r`), need (`delivered += r`, `committed -= r`, plus remainder adjustments), campaign revision, ledger. Exact rules in [DATA_MODEL.md](DATA_MODEL.md).
- **Cancel (pre-pickup):** transaction updating task → `CANCELLED`, stock (`reserved -= q`, `available += q`), need (`committed -= q`), campaign revision, ledger. Only OPEN/CLAIMED.
- **Resolve unresolved custody:** transaction updating task (`unresolvedQty → 0`), stock/additional need change by outcome, campaign revision, ledger.

See [DATA_MODEL.md](DATA_MODEL.md) for exact conditions and recipes.

## 6. Failure and consistency rules

| Situation | Behavior |
|---|---|
| Two volunteers claim same task | Conditional update; one 200, other `409 TASK_ALREADY_CLAIMED`; stock untouched |
| Two approvals or approval after stock/need change | Condition on campaign revision/stock/need versions fails; transaction writes nothing; return `409 STALE_PLAN` or `INSUFFICIENT_STOCK` |
| Retried command after success | State condition fails (e.g., task no longer OPEN/CLAIMED, plan no longer DRAFT); return `409 INVALID_TRANSITION`/current state, client refetches board |
| Plan too many bundles/actions | Reject before transaction with `422 PLAN_TOO_LARGE`; no writes |
| Lambda crashes mid-request | No transaction committed (DynamoDB atomic) or fully committed once; client refetch resolves state |
| Polling sees stale data briefly | Every view shows `revision` and `asOf`; mutations use current state/version from fetch and refetch on conflict |

There is no persisted HTTP idempotency-key table in the MVP. Conditional transitions + single atomic plan commit are the correctness guarantees; clients disable buttons while pending and refetch on conflicts.

## 7. Decisions

| ADR | Decision | Why |
|---|---|---|
| A1 | One API Lambda instead of per-domain services | Small bounded workload; fewer deploy units |
| A2 | Pure TypeScript allocator instead of Python CP-SAT | Instant deterministic fixture result; no separate runtime/container; fairness rule is easy to explain/test |
| A3 | Single DynamoDB table with campaign partition | All invariants fit in one `TransactWriteItems`; no cross-table joins/GSIs |
| A4 | Synchronous plan generation | Solver is milliseconds at fixture scale; removes queues/outbox/job machinery |
| A5 | Seeded demo personas, signed token | Avoids identity setup while still enforcing roles server-side; swap later |
| A6 | No S3/report/event infrastructure | Not needed for the track's hard parts; keep deployment small |
| A7 | Derived stale plans | Revision mismatch is sufficient; no background marker writes |

## 8. Future evolution (not MVP)

If this grows beyond the hackathon: real identity (Cognito), persisted idempotency keys, async solves for larger datasets, report artifacts in S3, multi-tenant org isolation, and event-driven replanning can be added behind existing ports without changing the domain invariants. Do not add them before the MVP works.
