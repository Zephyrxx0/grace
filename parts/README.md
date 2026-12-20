# Grace — MVP Build Parts

[← MVP docs](../docs/README.md)

Thirteen build parts. Each folder contains two files:

- **`SCOPE.md`** — what this part delivers, what it must **not** build yet, and the exit checklist.
- **`PLAN.md`** — ordered steps, files, interfaces, tests, and verification commands.

Work one part at a time. Do not start part N+1 until every box in part N's exit checklist is ticked and the work is committed.

## Parts

| Part | Done when… | Depends on | Effort | Key references |
|---|---|---|---|---|
| [part-01-foundation](part-01-foundation/SCOPE.md) | Monorepo installs, tests, builds; SAM template validates; no business logic | — | S | [ARCHITECTURE](../docs/ARCHITECTURE.md#3-repository-layout), [INFRASTRUCTURE](../docs/INFRASTRUCTURE.md) |
| [part-02-domain](part-02-domain/SCOPE.md) | Pure stock/need math, state transitions, allocator, explanations pass unit tests; fixture yields 40/40/40, 15/15, 6 bundles, 24 km | 01 | M | [ALLOCATION_ENGINE](../docs/ALLOCATION_ENGINE.md), [DATA_MODEL](../docs/DATA_MODEL.md) |
| [part-03-data](part-03-data/SCOPE.md) | Single-table repository, seed/reset scripts, every transaction recipe pass against DynamoDB Local incl. concurrency + conservation | 02 | L | [DATA_MODEL](../docs/DATA_MODEL.md) |
| [part-04-api-reads](part-04-api-reads/SCOPE.md) | Lambda handler, demo session auth, role/ownership middleware, read endpoints served locally with tests | 03 | M | [API_SPECIFICATION](../docs/API_SPECIFICATION.md), [ARCHITECTURE](../docs/ARCHITECTURE.md) |
| [part-05-api-planning](part-05-api-planning/SCOPE.md) | Stock receive, needs, generate-plan, atomic approve endpoints pass tests (stale, duplicate, role, validation) | 04 | M | [API_SPECIFICATION](../docs/API_SPECIFICATION.md), [DATA_MODEL](../docs/DATA_MODEL.md) |
| [part-06-api-tasks](part-06-api-tasks/SCOPE.md) | Claim, pickup, receive/partial, cancel, resolve endpoints; full backend fixture sequence passes | 05 | M | [API_SPECIFICATION](../docs/API_SPECIFICATION.md), [DATA_MODEL](../docs/DATA_MODEL.md) |
| [part-07-web-core](part-07-web-core/SCOPE.md) | Sign-in, shell, coordinator board reads, stock receive, need edit, activity; polling + conflict handling | 04–05 | L | [UI_UX](../docs/UI_UX.md) |
| [part-08-web-planning](part-08-web-planning/SCOPE.md) | Coordinator proposal generate/approve/stale + task cancel/resolve on `/board` | 07 (+06) | M | [UI_UX](../docs/UI_UX.md) |
| [part-09-web-mobile](part-09-web-mobile/SCOPE.md) | `/shelter` need edit + receipt + explanation; `/tasks` claim + pickup + polling; 360px | 07 (+06) | L | [UI_UX](../docs/UI_UX.md) |
| [part-10-lived-in](part-10-lived-in/SCOPE.md) | Four synthetic opening stock movements; trustworthy polling freshness and change feedback | 01–09 | M | [DATA_MODEL](../docs/DATA_MODEL.md), [UI_UX](../docs/UI_UX.md) |
| [part-11-consequence-history](part-11-consequence-history/SCOPE.md) | Need/receipt/approval previews; expandable task lifecycle and activity detail | 01–10 | M | [API_SPECIFICATION](../docs/API_SPECIFICATION.md), [UI_UX](../docs/UI_UX.md) |
| [part-12-operational-visuals](part-12-operational-visuals/SCOPE.md) | Data-grounded route schematic, coverage, grouping, filters, and mobile tabs | 01–11 | L | [ALLOCATION_ENGINE](../docs/ALLOCATION_ENGINE.md), [UI_UX](../docs/UI_UX.md) |
| [part-13-deploy-demo](part-13-deploy-demo/SCOPE.md) | Deployed Amplify + API Gateway/Lambda + DynamoDB works end-to-end; README, evidence, ≤3 min video | 10–12 | M | [INFRASTRUCTURE](../docs/INFRASTRUCTURE.md), [DEMO](../docs/DEMO.md) |

Effort: S ≈ small, M ≈ medium, L ≈ large. Parts 4–6 are backend; 7–12 are UI/product polish; 13 is AWS + submission.

## Global conventions (apply in every part)

- **Tooling:** Node 22 LTS, pnpm workspace, TypeScript strict, Vitest, `tsx` for scripts/local server. API bundled with esbuild to CJS (`apps/api/dist/handler.js`) because `sam` zips only that folder. Web is Next.js App Router + Tailwind, configured for static export (`output: 'export'`, `trailingSlash: true`) since all pages are client components.
- **Install versions:** install current stable of each library at the time of the part; the lockfile pins them. Don't use `latest` tags in infra/CI config.
- **Packages:** `@grace/contracts` (Zod schemas, error codes, static fixture/personas, response DTO types), `@grace/domain` (pure logic), `@grace/api` (Lambda handlers + DynamoDB repository), `@grace/web` (Next.js). Workspace packages export TS source; Next uses `transpilePackages`, esbuild/Vitest compile TS directly.
- **Personas are static fixture data in `@grace/contracts`**, not DynamoDB items. The six seeded personas:
  - `coordinator` — "Maya (Coordinator)", role `COORDINATOR`
  - `shelter-a-op` — "Oak Shelter Operator", role `SHELTER`, shelterId `shelter-a`
  - `shelter-b-op` — "Maple Shelter Operator", role `SHELTER`, shelterId `shelter-b`
  - `shelter-c-op` — "Pine Shelter Operator", role `SHELTER`, shelterId `shelter-c`
  - `vol-1` — "Ravi (Volunteer)", role `VOLUNTEER`
  - `vol-2` — "Sam (Volunteer)", role `VOLUNTEER`
- **Quantity bounds (validators):** stock receipt `1..10000`; requested need `0..10000`; integer only; `bundleCapacity = 60` comes from campaign meta. These caps keep the allocator's unit loop bounded.
- **Error model:** `AppError { code, status, message, details? }`. Codes/HTTP statuses exactly as in [API_SPECIFICATION](../docs/API_SPECIFICATION.md#error-codes). Internal failures become `500 INTERNAL_ERROR` with no internals leaked.
- **Authorization:** token comes from `Authorization: Bearer <token>`; role, `sub`, `shelterId` never come from body/query. Database layer (repo commands) enforces role + ownership as well; handlers only authenticate and validate bodies. UI never relies on hiding buttons.
- **No secrets in repo:** `.env` files are ignored; only `.env.example` is committed.
- **Synthetic data only:** no real names, addresses, PII, or real impact claims. `SYNTHETIC DEMO` banner on every web screen.
- **Commit after each part.** Small commits inside a part are fine.

## Verification commands (root)

| Command | Added in | What it does | Needs Docker | Needs AWS |
|---|---|---|---|---|
| `pnpm install` | 01 | Install workspace deps | — | — |
| `pnpm test` | 01 (real tests from 02) | Unit tests: contracts, domain, pure API/Auth tests | no | no |
| `pnpm --filter @grace/api build` | 01 | Bundle Lambda to `apps/api/dist/handler.js` | no | no |
| `pnpm --filter @grace/web build` | 01 | Static export to `apps/web/out` | no | no |
| `sam validate --lint --template-file infra/template.yaml` | 01 | Validate SAM template | no | no (SAM CLI) |
| `docker compose up -d dynamodb` | 01 | Start DynamoDB Local on :8000 | yes | no |
| `pnpm seed:local` / `pnpm reset:local` | 03 | Seed/reset local table `grace` | yes | no |
| `pnpm test:integration` | 03 | Repo + API handler tests against DynamoDB Local (`grace-test`) | yes | no |
| `pnpm dev:api` | 04 | Local API adapter on http://localhost:4000 | yes | no |
| `pnpm dev:web` | 07 | Next dev server on http://localhost:3000 | yes (API) | no |
| `pnpm seed:demo` | 03 (used in 13) | Seed deployed table (requires `APP_ENV=demo`, refuses `production`) | no | AWS creds |

## Reading order for a new part

1. Read that part's `SCOPE.md`, then `PLAN.md`.
2. Skim the referenced sections in `docs/`.
3. Build, verify, tick the checklist, commit.
4. Only then open the next part's SCOPE.
