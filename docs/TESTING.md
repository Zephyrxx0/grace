# Grace — Testing & Acceptance (MVP)

[← README](README.md) · v2.0 MVP

## 1. Tools and layers

| Layer | Tool | Scope |
|---|---|---|
| Domain unit | Vitest | Stock/need math, state transitions, allocator, explanations |
| Contracts | Vitest + Zod | Request/response schemas, fixture validity |
| Integration | Vitest + DynamoDB Local | Conditional writes, transactions, conservation, concurrency |
| API/auth | Vitest / handler tests | Role checks, ownership, error codes |
| E2E UI | Playwright if time; otherwise manual script | Sign-in → full flow on deployed stack |
| Deployed smoke | Manual, recorded | Amplify → API Gateway → Lambda → DynamoDB |

All tests use synthetic fixture data. Do not report unrun or skipped checks as passing.

## 2. Invariants (release blockers)

1. **Stock conservation:** for every `(point, sku)`, `receivedTotal = available + reserved + inTransit + delivered + lost`; every bucket ≥ 0 after every successful command and every rejected command (no change).
2. **No double claim:** a task has at most one `claimedBy`; exactly one of two concurrent claims succeeds.
3. **No double approval:** a plan commits at most once; approval requires current campaign revision and DRAFT state; failure leaves zero tasks/stock/need/ledger writes.
4. **No over-allocation:** approval cannot make any stock `available < 0` or any need `committed > requested - delivered`; proposal cannot exceed available stock or actionable need.
5. **Custody truth:** `receivedQty` never exceeds picked-up quantity; delivered is only increased by confirmed receipt or explicit `DELIVERED` resolution; unresolved remains in `inTransit`; `remainingExpected=false` reduces committed by the remainder but does not mark it delivered.
6. **Mid-route lock:** a PICKED_UP/PARTIALLY_RECEIVED task cannot be cancelled; new proposals never consume reserved/in-transit stock; need edits never mutate stock/tasks.
7. **Authorization:** volunteer/shelter cannot call coordinator commands; a shelter cannot read/edit another shelter's needs or receive its tasks; forged body role/shelterId has no effect.
8. **Traceability:** every stock bucket change has a movement row in the same transaction.
9. **Determinism:** allocator returns identical transfers/bundles for identical input, regardless of input array order.

## 3. Critical tests

| ID | Arrange / action | Expected |
|---|---|---|
| T01 | Receive 20 at north blankets (80→100); read stock | available 100, receivedTotal 100, version +1, movement `RECEIVE_STOCK`, revision +1; conservation holds |
| T02 | Generate plan for 120 blankets vs 3×100 standard needs; approve | Transfers 40/40/40; sources north→Oak 40, south→Maple 40, north→Pine 40; 3 OPEN tasks; north blankets available 0/reserved 80 (Oak 40 + Pine 40); south available 0/reserved 40 (Maple); needs committed 40 each; 180 actionable unmet; revision +1 |
| T03 | Two concurrent `POST /plans/{id}/approve` with same revision | One 200; other 409; task count 3, stock/need/ledger exactly one application; no partial writes |
| T04 | Generate plan; update a need; then approve old plan | 409 STALE_PLAN with current revision; no tasks/stock changes |
| T05 | Generate plan; receive stock after generation; approve old plan | 409 STALE_PLAN; stock receipt remains, no plan effects |
| T06 | Two concurrent `claim` on same OPEN task | One 200 CLAIMED; one 409 TASK_ALREADY_CLAIMED; stock unchanged; one claimedBy |
| T07 | Claim then pickup by claimant | Task PICKED_UP; source reserved −q, inTransit +q; need unchanged; revision +1; movement `PICKUP`; conservation holds |
| T08 | Non-claiming volunteer pickup; coordinator pickup; non-owner cancel | 403/409; no changes |
| T09 | 40 picked up; receive 35, remainingExpected=false | Task PARTIALLY_RECEIVED, receivedQty 35, unresolvedQty 5; stock inTransit 5, delivered 35; need delivered 35, committed reduced by 40 (35 received + 5 not expected); actionable 65; revision +1 |
| T10 | Same as T09 but remainingExpected=true | Task PARTIALLY_RECEIVED, unresolvedQty 5, remainingExpected true; stock inTransit 5, delivered 35; need delivered 35, committed 5; actionable 60 |
| T11 | Re-send same receive requestId | 409 DUPLICATE_REQUEST; no double delivered/stock/need change |
| T12 | Receive 40 of 40 | DELIVERED; inTransit 0; delivered 40; need committed 0, delivered 40; no unresolved |
| T13 | Resolve 5 unresolved as RETURNED / LOST / DELIVERED | RETURNED: inTransit 0, available +5; LOST: lost +5; DELIVERED: delivered +5 and need delivered +5; task unresolved 0, resolvedAt set; revision +1 |
| T14 | Cancel OPEN/CLAIMED task before pickup | CANCELLED; stock reserved −q, available +q; need committed −q; revision +1; new proposal can use freed stock |
| T15 | Cancel PICKED_UP/PARTIALLY_RECEIVED/DELIVERED task | 409 INVALID_TRANSITION; no changes |
| T16 | Need lowered below delivered+committed (e.g., requested 30 vs delivered 35) | `overCommitted=true`, `actionable=0`; no auto-cancel/stock change; approval of new plan cannot allocate to it; message instructs coordinator review |
| T17 | Need increase mid-route while another task is picked up | New revision; old draft stale; new proposal uses only available stock; picked-up/in-transit task untouched; unmet/urgent explanation reflects locked stock |
| T18 | Two concurrent stock receipts with different requestIds | One transaction applies; the other gets `409 VERSION_CONFLICT` from the shared stock version; after refreshing and retrying with a new version, the final stock equals the sum of committed receipts, conservation holds, no negative |
| T19 | Role matrix direct calls | Volunteer cannot approve/cancel/receive; shelter A cannot patch shelter B need or receive B task; coordinator-only endpoints reject others |
| T20 | Allocator: urgent far shelter vs near standard | Urgent funded first; remaining stock fair-shared; reason codes match; no standard allocation beyond stock |
| T21 | Allocator: zero stock, requested=0, over-committed, 100-unit split | Empty proposal with correct reasons; `minCoveragePermille=null` when no requested; 100 → 60+40; ≤20 bundle cap enforced |
| T22 | Invalid input: negative/zero receipt, non-integer qty, unknown fields, bad UUID, unknown task/plan | 400/404; no writes |
| T23 | Plan too large (>20 bundles) | 422 PLAN_TOO_LARGE; no plan/task/stock writes |
| T24 | Conservation property test over random valid operation sequences | Invariant holds after every step; buckets never negative |

Add an integration test that performs the full fixture sequence: approve → claim → pickup → partial receipt → resolve, checking all counters and ledger rows.

## 4. API and auth tests

- Token signature tampering, expired token, missing header → 401.
- `personaId` unknown → 400/404; body-supplied `role` ignored.
- Shelter token: `GET /shelter` returns only own rows; direct `PATCH` for peer need → 403; `receive` for peer task → 403.
- Volunteer token: `POST /plans`, `approve`, `cancel`, `resolve` → 403.
- Coordinator can perform all commands; cannot claim a task (role not volunteer) unless explicitly allowed (MVP: no).
- CORS preflight from allowed origin passes; other origin does not get allowed headers.
- Errors use standard envelope; no token/secret/body echo in errors/logs.

## 5. UI/manual acceptance

On a deployed stack with synthetic data:

1. Sign in as coordinator → board shows fixture counts and revision.
2. Receive a small donation → stock and activity update; revision increments.
3. Edit a need → actionable changes; existing draft (if any) shows STALE and Approve disabled.
4. Generate proposal → transfers/explanations match [ALLOCATION_ENGINE.md](ALLOCATION_ENGINE.md) for the fixture.
5. Approve → tasks appear; balances move available→reserved; needs committed increase.
6. Two browser contexts (vol-1, vol-2) → both see bundle; claim simultaneously → one succeeds, one sees clear conflict and refreshed list; no stock change.
7. Winner confirms pickup → state PICKED_UP; source reserved→inTransit.
8. Shelter A confirms partial receipt 35/40, remainder not expected → 35 delivered, 5 unresolved, need reopens by 5; no fake full delivery.
9. Coordinator cancels another pre-pickup bundle → stock available again; generates revised proposal; in-transit bundle stays locked.
10. Resolve unresolved 5 as RETURNED/LOST/DELIVERED → counters match [DATA_MODEL.md](DATA_MODEL.md).
11. Try direct unauthorized API calls with each token → rejected; UI never exposes actions the role lacks.
12. Refresh direct routes `/board`, `/shelter`, `/tasks` on Amplify → load correctly (SSR/hosting smoke).
13. Keyboard-only and 360px viewport: complete shelter receipt and volunteer claim; focus visible; status not color-only.
14. Verify no secrets/PII in repo, client env, logs, or fixture.

## 6. Release gate

The MVP is demo-ready only when:

- T02–T18 critical transaction/concurrency tests pass (or the deployed equivalents are demonstrated and recorded).
- Conservation invariant and role matrix tests pass.
- Full deployed flow in §5 succeeds with AI/services outside scope disabled.
- Stale/duplicate/conflict paths are recoverable in the UI.
- README accurately lists shipped features and limitations, AWS services used, synthetic data, and AI coding tools used.

If a test fails, fix the invariant/transaction, not the test. Never hide a failure in the demo by manually editing DynamoDB.
