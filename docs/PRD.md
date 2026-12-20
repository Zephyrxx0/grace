# Grace — Product Requirements (MVP)

[← README](README.md) · v2.0 MVP · 20 December 2026

## 1. Purpose

Grace turns donated winter essentials into delivered bundles while keeping every unit's custody accurate. It is built for a small volunteer group with collection points, nearby shelters and volunteers who pick up bundles.

**Track prompt (Blanket Run):** show what each collection point has, what nearby shelters asked for, and which pickups volunteers claimed. The hard part is keeping stock accurate when two volunteers claim the same bundle or a shelter's needs change mid-route.

**Identity that stays:** allocation decisions are deterministic, explained from the actual numbers, and approved by a human. The system never silently reroutes or discards stock.

**Synthetic demo only:** all organizations, people, locations, stock and needs are fictional. No real beneficiary data. No claims of real humanitarian impact.

## 2. Personas

One seeded campaign. One person may visually switch persona on the demo sign-in screen; each session has exactly one role.

| Persona | Job to be done | Permissions |
|---|---|---|
| Coordinator | Watch stock and needs, receive donations, generate/approve plans, manage pre-pickup cancellations, resolve unresolved custody | All reads; receive stock; create/update needs; generate/approve plans; cancel pre-pickup tasks; resolve unresolved custody |
| Shelter operator | Report what the shelter needs, see incoming deliveries and why, confirm what actually arrived | Read/update own need; read own incoming tasks and explanation; confirm receipt for own shelter |
| Volunteer | Claim a bundle and pick it up | List open bundles; claim; confirm pickup for own claimed bundles; view own tasks |

Roles are enforced in the API Lambda from a signed demo session token. The client never sends a trusted `role` or `shelterId` in a command body.

## 3. Core workflow

1. **Seed campaign** with collection points, stock, shelters, needs, and volunteers.
2. **Stock:** coordinator records received donations at a collection point; stock is tracked as `available`, `reserved`, `inTransit`, `delivered`, `lost`.
3. **Needs:** each shelter has a requested quantity per SKU and an `urgent` flag. Needs can be changed at any time, including after a plan is approved or a pickup is in transit.
4. **Proposal:** coordinator clicks Generate. The allocator reads only `available` stock and current needs, computes a fair allocation (urgent first, then max-min fair share), assigns nearest sources, and splits each point→shelter transfer into bundle tasks of at most 60 units. The DRAFT plan includes per-shelter explanation and unmet quantities. Generating has no stock/need side effects.
5. **Approval:** coordinator reviews and approves. One DynamoDB transaction checks current revision/versions/balances, moves stock `available → reserved`, increases each need's `committed`, creates `OPEN` tasks, writes ledger movements, marks the plan `APPROVED`, and bumps the campaign revision. Stale or conflicting approval returns `409` with no partial writes.
6. **Claim:** volunteer claims an `OPEN` task. Conditional update guarantees one winner. Stock buckets do not change.
7. **Pickup:** claiming volunteer confirms pickup. One transaction moves stock `reserved → inTransit` on the task's source point. The task becomes `PICKED_UP`.
8. **Receipt:** the destination shelter operator (or coordinator) records the actual quantity received and whether any remaining quantity is still expected.
   - Full receipt → `DELIVERED`.
   - Partial and remainder expected → `PARTIALLY_RECEIVED`, remainder stays committed and in transit.
   - Partial and remainder not expected → `PARTIALLY_RECEIVED`, remainder stays as unresolved custody in `inTransit`, the need's `committed` is reduced by the remainder so actionable need reopens by that amount. Nothing is marked delivered that was not received.
9. **Mid-route need change:** updating a need bumps campaign revision and makes existing DRAFT plans stale. It never edits tasks or picks up stock automatically. If a shelter lowers its need below `delivered + committed`, the need is flagged `overCommitted`; coordinator may cancel `OPEN`/`CLAIMED` tasks before pickup, which atomically returns stock to `available` and reduces `committed`. Regenerating a plan uses only current `available` stock; `PICKED_UP`/in-transit tasks stay locked.
10. **Unresolved custody:** coordinator resolves remaining unresolved quantities as `RETURNED` (inTransit → available), `LOST` (inTransit → lost), or `DELIVERED` (inTransit → delivered; increases need delivered).
11. **Activity:** append-only movement rows are visible to the coordinator as a simple list; board and shelter explanations are always derived from current numbers.

There are no background jobs, auto-approvals, or auto-reallocations.

## 4. Functional requirements

| ID | Requirement | Acceptance |
|---|---|---|
| FR-01 | Seeded campaign, fixture data, demo personas and server-enforced roles | Personas load; volunteer/shelter cannot call coordinator commands; shelter cannot read or edit another shelter's data |
| FR-02 | Collection-point stock with bucket accounting and verified receiving | `available + reserved + inTransit + delivered + lost = receivedTotal` after every operation; coordinator can receive a positive quantity and it appears in stock + ledger |
| FR-03 | Shelter needs with requested quantity, urgent flag, and updates | Shelter updates own need; `actionable = max(0, requested - delivered - committed)` updates immediately; urgent flag is visible on board |
| FR-04 | Deterministic fair allocation proposal with explanation | Same input state returns same transfers; urgent needs served before standard; 120 vs 3×100 standard yields 40/40/40; nearest source chosen; explanation matches numbers |
| FR-05 | Atomic plan approval and stale rejection | Concurrent approvals against same revision: one wins, one `409`; need/stock change between proposal and approval returns `409`/stale with zero writes |
| FR-06 | Volunteer claims and pickup | Two concurrent claims on same task: one `200`, one `409`; stock unchanged by claim; pickup moves `reserved → inTransit` |
| FR-07 | Shelter receipt including partial and unresolved custody | 40 picked up, 35 received, remainder not expected → 35 delivered, 5 remain inTransit unresolved, need committed reduced by 5, task `PARTIALLY_RECEIVED`; later resolution applies returned/lost/delivered correctly |
| FR-08 | Mid-route need change behavior | Lowering need below committed flags `overCommitted` without auto-cancel; cancelling OPEN/CLAIMED task restores available and reduces committed; cancelling PICKED_UP rejected; revised proposal uses no locked stock |
| FR-09 | Traceable movements and plain-language explanation | Every stock change has a ledger row; board/shelter explanation shows requested, delivered, committed, proposed, unmet and relevant reason codes |
| FR-10 | Deployed AWS MVP | Amplify-hosted UI calls API Gateway → Lambda → DynamoDB; full flow works on deployed stack with synthetic data and no AI/services outside scope |

## 5. Non-functional requirements

| ID | Target |
|---|---|
| NFR-01 | Zero negative stock or double effects in concurrency/retry tests; conservation invariant holds after every operation |
| NFR-02 | No cross-role or cross-shelter access; all authorization server-side; no secrets in client env or repo |
| NFR-03 | Fixture size: ≤ 4 collection points, ≤ 10 shelters, ≤ 3 SKUs, ≤ 20 tasks per plan; plan generation < 1s API-side; warm API reads < 1s target (not measured yet) |
| NFR-04 | Usable at 360px for volunteer/shelter flows; keyboard-accessible controls, visible focus, non-color status text; synthetic demo banner always visible |
| NFR-05 | AI is not used at runtime; no external paid APIs required; reports/explanation are deterministic |

## 6. Metrics and definitions

Per SKU (never combine blankets and jackets into one unexplained percentage):

| Term | Definition |
|---|---|
| `requested` | Shelter's stated requirement for the window |
| `delivered` | Units confirmed received by the shelter |
| `committed` | Reserved pre-pickup units + in-transit units still reliably expected |
| `actionable` | `max(0, requested - delivered - committed)` |
| `proposed` | New units in a DRAFT plan for the need |
| `remainingUnmet` | `max(0, actionable - proposed)` for a draft; `actionable` on live board |
| `coverage` | `min(delivered + committed, requested) / requested`; `N/A` if `requested = 0` |
| `proposedCoverage` | `(delivered + committed + proposed) / requested` labeled as proposed |
| `bundle` | One pickup task of at most `BUNDLE_CAPACITY` (60) units, one collection point → one shelter |
| `estimatedKm` | Sum over bundles of fixture distance (km) × 1 (one-way proxy; not route distance) |

Delivered units are not people served.

## 7. Non-goals

Not in the MVP: multi-tenant organizations, memberships/invitations, donor or public pages, pledges, Cognito or production identity, Python/OR-Tools solver, multi-strategy comparison, Simulation Lab, SQS/outbox/DynamoDB Streams/EventBridge/S3, report worker or HTML/CSV/PDF/XLSX exports, AI extraction/narratives, weather, maps/geocoding, assessment review queues, tiers P1–P4, outreach, grievances, aggregate distribution confirmation, notifications, imports, offline queue, substitutions, batch/lot origins, cross-campaign pools, and any autonomous dispatch or rerouting.

## 8. Release checklist

- [ ] Deployed Amplify page loads seeded fixture and demo personas.
- [ ] Receive stock → update need → generate proposal → approve plan.
- [ ] Two browsers claim same bundle simultaneously: exactly one wins.
- [ ] Pickup → partial receipt: buckets and need counters match [DATA_MODEL.md](DATA_MODEL.md).
- [ ] Need change mid-route leaves picked-up stock locked; pre-pickup cancel frees stock; revised proposal reflects it.
- [ ] Stale approval rejected with no side effects.
- [ ] Role/shelter authorization tests pass.
- [ ] Conservation invariant holds across tests.
- [ ] README documents shipped features, architecture, setup, AWS usage, limitations, synthetic data, and AI coding tools used.
- [ ] Demo video ≤ 3 minutes, recorded against frozen deployment.
