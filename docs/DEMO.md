# Grace — Demo & Submission Plan (MVP)

[← README](README.md) · v2.0 MVP

## 1. Story

Scarcity, not surplus. The same 120 donated blankets cannot cover 300 requested. Show who gets what, why, what a volunteer actually claimed, and what happens when a shelter changes its need after pickup. All names, locations, distances and quantities are synthetic; no claim of real impact.

## 2. Deterministic fixture

Campaign `winter-demo`, revision 1.

**Collection points**

| Point | Blankets | Jackets |
|---|---:|---:|
| North Depot | 80 available | 18 available |
| South Depot | 40 available | 12 available |

**Shelters and needs**

| Shelter | Blankets requested | Jackets requested | Notes |
|---|---:|---:|---|
| Oak Shelter (`shelter-a`) | 100 | 20 | standard |
| Maple Shelter (`shelter-b`) | 100 | 15 | standard |
| Pine Shelter (`shelter-c`) | 100 | — | standard initially; demo marks urgent and raises to 130 mid-route |

All delivered/committed start at 0. Distances (km, one-way fixture proxy):

| From \ To | Oak | Maple | Pine |
|---|---:|---:|---:|
| North Depot | 2 | 5 | 9 |
| South Depot | 4 | 3 | 6 |

Bundle capacity: 60 units.

**Initial proposal (all SKUs):**

- Blankets: 120 vs 300 standard → Oak 40, Maple 40, Pine 40; 180 unmet.
  - Sources: Oak 40 from North (2 km), Maple 40 from South (3 km), Pine 40 from North (9 km).
  - Bundles: 3 (40 each); estimated loaded km = 2 + 3 + 9 = 14.
- Jackets: 30 vs Oak 20 / Maple 15 → Oak 15, Maple 15; Oak 5 and Maple 0 remain unmet.
  - Sources: Oak 15 from North (2 km); Maple 12 from South (3 km) + 3 from North (5 km).
  - Bundles: 3 (15, 12, 3); estimated loaded km = 2 + 3 + 5 = 10.
- Total plan: 6 bundles, 24 estimated km. Always report computed values from the deployed run, not this table if code differs.

**After approval:**

- North blankets: available 0, reserved 80 (Oak 40, Pine 40); South blankets: available 0, reserved 40 (Maple).
- North jackets: available 0, reserved 18 (Oak 15, Maple 3); South jackets: available 0, reserved 12 (Maple).
- Needs committed: Oak blankets 40, Maple 40, Pine 40; Oak jackets 15, Maple 15.
- All six tasks OPEN.

## 3. Demo sequence (≤3 minutes)

| Time | Action | Expected evidence |
|---|---|---|
| 0:00–0:25 | Open sign-in; show synthetic banner. Sign in as coordinator; show board: 120 blankets/300 requested, 30 jackets/35 requested, 3 shelters, 2 points. | Fixture counts, revision 1 |
| 0:25–0:55 | Generate proposal; show fair 40/40/40 blanket split, jacket split, sources, unmet, explanations. Approve. | DRAFT plan → APPROVED; 6 tasks; stock available→reserved; committed updated |
| 0:55–1:20 | Open volunteer 1 and volunteer 2 in two contexts. Both click Claim on the same Oak blanket bundle at the same moment. | One `CLAIMED`; the other sees "Another volunteer just claimed this bundle" and a refreshed list; stock unchanged |
| 1:20–1:40 | Winner confirms pickup. | Task `PICKED_UP`; North blankets reserved 80→40, inTransit 40; revision +1 |
| 1:40–2:10 | Sign in as Pine shelter operator; raise blankets to 130 and mark urgent. Show explanation/impact; switch to coordinator: draft is stale/urgent unmet; locked in-transit Oak bundle untouched. Cancel Maple's pre-pickup blanket bundle; regenerate. | Pine 40 committed, 90 actionable; after cancellation Maple committed 0, South blankets available 40; revised plan proposes 40 South→Pine; Oak in-transit stays locked |
| 2:10–2:35 | Approve revised plan; sign in as Oak shelter; confirm partial receipt of the 40 picked-up blankets: 35 received, remainder not expected. | 35 delivered; 5 unresolved custody in transit; Oak committed 0; actionable 65; no fake full receipt |
| 2:35–2:50 | Coordinator resolves the 5 as RETURNED (or LOST); show final board and activity. | inTransit 0, available 5; ledger rows; delivered 35; unmet visible |
| 2:50–3:00 | Show deployed architecture: Amplify → API Gateway/Lambda → DynamoDB; mention synthetic data and AI off. | Console/stack outputs redacted |

If the exact split differs slightly due to tie-breaking or code changes, show the actual result and explanation; do not hardcode the demo text.

## 4. What to capture as evidence

- Initial and final board screenshots with revision and `asOf`.
- Proposal output: transfers, bundles, per-shelter explanation, metrics.
- Concurrent claim: one success and one `409`/conflict banner (recorded live or a test run).
- Pickup and partial receipt screens with task/need/stock counters.
- Mid-route change: old plan stale, locked in-transit task unchanged, cancellation, revised plan.
- Activity/ledger rows for the sequence.
- Deployed AWS evidence: Amplify URL, API base (redact account IDs), DynamoDB table screenshot/CLI output (synthetic items only), Lambda/API success metrics if available.
- Test output for conservation, claim race, approval race, partial receipt.

Never show a mock as live AWS. Never include tokens, account IDs, or real personal data in screenshots.

## 5. README / submission checklist

- [ ] Public repository with this `docs/` folder, `parts/` build plans, and code.
- [ ] README: quickstart, actual shipped features (and what is not built), AWS services used, setup/env vars, seed/reset steps, demo link, limitations, synthetic-data warning, AI coding tools disclosed.
- [ ] Demo video ≤ 3 minutes, recorded against the frozen deployed build.
- [ ] No credentials, `.env`, tokens, account IDs, or PII in repo.
- [ ] Verify event portal rules/deadline before submitting; do not claim eligibility or real-world validation.
- [ ] State clearly: Grace is a prototype; humanitarian decisions are human-owned; all data is synthetic.
- [ ] If a feature is partially built or disabled, say so; never present deferred scope as shipped.

## 6. Optional evidence (if already working)

- Two simultaneous approval requests: one `APPROVED`, one `409 STALE_PLAN`/`INVALID_TRANSITION`, no duplicate tasks.
- Conservation invariant output after a random operation sequence.
- 360px shelter receipt and volunteer claim screenshots.
- CloudWatch log lines with correlation IDs and no secrets (redacted).
