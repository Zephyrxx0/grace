# Grace — Implementation Plan (MVP)

[← README](README.md) · v2.0 MVP

## 1. Delivery strategy

Build one vertical slice and stop. Do not scaffold deferred features (no empty event, AI, report, or simulation folders). The first working path is:

**seed → board read → generate plan → approve → claim → pickup → partial receipt**

Then add stock receipt, need edits, cancellation, resolution, and polish. Keep the domain pure and tested before wiring DynamoDB and UI. Prefer one clean deployed flow over many half-built screens.

## 2. Work packages

| ID | Work package | Depends on | Exit criteria |
|---|---|---|---|
| W01 | Repo + workspace: pnpm, Next.js App Router, TS strict, Tailwind, Vitest, ESLint/format, SAM skeleton, env examples | — | `pnpm test` and `pnpm --filter @grace/web build` pass locally; no deferred folders |
| W02 | Contracts + fixture + pure domain: Zod schemas, IDs, fixture data, stock/need math, state transitions, allocator, explanations | W01 | Unit tests for conservation, need formulas, allocator (40/40/40, urgent, bundle split), transition guards |
| W03 | DynamoDB repository + local dev: table create, campaign query, conditional writes, transaction recipes, seed/reset scripts | W02 | Local seed produces fixture; repository integration tests pass for claim/approve/pickup/receipt; reset only demo prefix |
| W04 | API auth + reads: demo personas, signed token, role/ownership middleware, `/board`, `/shelter`, `/volunteer/tasks`, `/activity`, `/health` | W02–W03 | Handler tests for auth matrix; board output matches fixture; no cross-shelter leakage |
| W05 | Stock receipt + needs: receive stock, create/patch need, revision bump, stale draft derivation, impact response | W03–W04 | Tests T01, T16, T19; board updates; duplicate request handling |
| W06 | Proposal + approval: generate plan, task/bundle split, atomic approval transaction, stale/insufficient errors | W02–W05 | Tests T02–T05, T23; concurrent approval one winner; zero partial writes |
| W07 | Task lifecycle: claim, pickup, receive (full/partial/unresolved), cancel pre-pickup, resolve custody | W06 | Tests T06–T15, T18, T24; full fixture sequence passes |
| W08 | Web UI: sign-in, coordinator board, shelter view, volunteer tasks, dialogs, polling, conflict/empty/loading states | W04–W07 | Manual UI acceptance in [TESTING.md](TESTING.md) on local stack; 360px flows |
| W09 | Deploy + demo: SAM/Amplify, seed deployed table, smoke, README, video | W08 | Deployed flow works; evidence recorded; README accurate |

## 3. Suggested build order in small increments

1. **Domain first (pure):** write types + fixture + allocator + transition functions; test them with no AWS. If allocation/explanation tests are green, the hardest logic is done.
2. **Repository + seed:** wire DynamoDB access, create table, seed fixture, query board. Verify the seed numbers against [DATA_MODEL.md](DATA_MODEL.md).
3. **API reads + auth:** implement demo token and board/shelter/volunteer reads; test the role matrix before commands.
4. **First write path:** receive stock and edit need (simple transactions), then plan generation (read-only), then approval (the critical transaction). Do not build UI for these until approval tests pass.
5. **Task path:** claim (conditional update), pickup, receipt, cancel, resolve. Run concurrency tests with two clients against DynamoDB Local.
6. **UI:** build `/` and `/board` first, then `/tasks` (claim/pickup), then `/shelter` (need edit/receipt). Wire polling and conflict banners last.
7. **Deploy early enough to fix CORS/Amplify issues:** a deployed skeleton is worth more than local polish. Deploy backend + web after W04, then redeploy after W07/W08.
8. **Freeze features** at least a couple of hours before the deadline; record the demo against the frozen deployment; finish README/submission.

## 4. Minimum defensible submission

If time is shorter than the full plan, still deliver this path on the deployed stack:

1. Seeded fixture with 2 points, 3 shelters, blankets (and jackets if cheap).
2. Generate + approve a fair plan (40/40/40 blankets).
3. Two volunteers race to claim one bundle; one winner.
4. Pickup + partial receipt (35/40, 5 unresolved) with correct counters.
5. Need change mid-route with locked in-transit stock; cancel a pre-pickup bundle and regenerate.
6. Read-only activity/explanation.
7. Real AWS deployment evidence.

If you must choose between a polished page and a correct transaction, choose the transaction; show the raw but clear UI.

## 5. Fallback cuts (in order)

1. Drop the jacket SKU; keep blankets only.
2. Drop the stock-receipt UI (keep seeded stock and reset script).
3. Drop the activity UI (keep ledger writes and show only counts).
4. Drop unresolved-custody resolution actions (still show unresolved quantity; document as follow-up).
5. Drop the urgent flag (one fair-share policy) but keep explanations/unmet.
6. Replace signed demo tokens with `DEMO_MODE` persona headers validated server-side, clearly labeled demo-only.
7. Drop the "remainder still expected" path; keep partial receipt with remainder not expected (the demo case).

**Never cut:** atomic claim, atomic approval/stale check, conservation math, in-transit lock on mid-route change, partial receipt truth, server-side role checks, deployed AWS proof, synthetic labeling, truthful README.

## 6. Definition of done

A work item is done when:

- Its contract and error paths are implemented and tested (valid, invalid, unauthorized, duplicate/conflict where relevant).
- No stock invariant is violated; no partial writes on failure.
- Errors are visible and recoverable in the UI; no dead ends.
- No secrets/PII in repo, client env, logs, or fixtures.
- The deployed integration is smoke-tested if it touches AWS.
- Docs/README match actual behavior; no unbuilt feature claimed.

Keep `main` deployable; work on short branches; review transaction/solver/authorization changes carefully. Treat AI-generated code as ordinary code: review, test, and disclose AI coding tools in the submission.

## 7. Suggested repo tasks

- Root `README.md`: quickstart, actual shipped scope, AWS services, demo link/video, limitations, synthetic-data warning, AI tool disclosure.
- `pnpm-workspace.yaml`, root scripts: `dev:web`, `dev:api`, `test`, `seed:local`, `reset:local`, `seed:demo`, `build`.
- `packages/contracts`: Zod schemas + shared types; export a fixture JSON for tests.
- `packages/domain`: pure functions with explicit inputs/outputs; no imports outside TS standard/shared types.
- `apps/api`: `handler.ts` (HTTP mapping), `routes/`, `repository/`, `auth/`; keep route handlers thin.
- `apps/web`: `app/` routes, `components/`, `lib/api.ts`, `lib/session.ts`, polling hook.
- `infra/template.yaml`, `infra/samconfig.example.toml`, `apps/web/amplify.yml` if needed.
- `scripts/seed.ts`, `scripts/reset.ts` with `APP_ENV` guard.
- `tests/`: domain unit tests next to packages; integration tests under `tests/integration/`.
- `.env.example` files; no real secrets.
- Optional `docker-compose.yml` for DynamoDB Local.

## 8. Post-MVP backlog (do not start before demo)

Real identity and tenant isolation; persisted idempotency; async solver for larger datasets; event-driven automatic replanning; S3 report artifacts/HTML/CSV; Simulation Lab; multi-strategy comparison; assessment review/freshness/outreach; reservation reconsideration; maps/weather; public needs/pledges; AI intake/narratives; notifications; imports/PDF/XLSX; offline queue; batch/lot origins and substitutions. Add only after measuring a need.
