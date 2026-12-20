# Part 01 — Foundation (repo, tooling, SAM skeleton)

[← Parts index](../README.md) · Next: [Part 02](../part-02-domain/SCOPE.md)

## Goal

A reproducible monorepo that installs, tests, builds, and validates its deploy template — with zero business logic. Every later part adds real code to a working skeleton.

## Depends on

Nothing (new repo in `/home/zeph/Code/grace.bak`).

## In scope

- `git init`, `.gitignore`, initial commit.
- pnpm workspace: `apps/web`, `apps/api`, `packages/domain`, `packages/contracts`.
- Shared `tsconfig.base.json` (strict), per-package `tsconfig.json`, a `typecheck` script in each package.
- Vitest wired in every package with one trivial passing test.
- `apps/web`: Next.js App Router + TypeScript + Tailwind scaffold, static export config, placeholder pages for `/`, `/board`, `/shelter`, `/tasks` showing the synthetic-demo notice. Builds to `apps/web/out`.
- `apps/api`: Lambda handler stub (`src/handler.ts`, `src/http.ts` minimal) bundled by esbuild to `apps/api/dist/handler.js` (CJS). Stub returns `404 NOT_FOUND` envelope; no routes.
- `infra/template.yaml`: DynamoDB table `GraceTable`, `ApiFunction` Lambda, API Gateway HTTP API with CORS and `/v1/{proxy+}` route, least-privilege IAM policy, outputs. Validates with `sam validate --lint`.
- `docker-compose.yml` with DynamoDB Local on port 8000.
- `apps/web/.env.example`, `apps/api/.env.example`, `infra/samconfig.example.toml`.
- Root scripts that can exist now: `test`, `typecheck`, `build`, `dev:api` (stub server optional in this part; real one in part 04), `dev:web`.

## Out of scope (do NOT build yet)

- Any stock/need math, state machines, allocator, explanation logic.
- Any DynamoDB access, seed/reset scripts, integration tests.
- Auth/session tokens, real API routes, real UI components.
- Deploying to AWS.
- Any folders for deferred features (`events/`, `ai/`, `reports/`, `simulation/`, etc.).

## Exit checklist

- [ ] `pnpm install` succeeds from a clean checkout and `pnpm-lock.yaml` is committed.
- [ ] `pnpm -r test` passes (trivial tests exist in each package).
- [ ] `pnpm -r typecheck` passes.
- [ ] `pnpm --filter @grace/api build` writes `apps/api/dist/handler.js`; importing it exposes `handler`.
- [ ] `pnpm --filter @grace/web build` writes `apps/web/out/index.html` (plus `/board`, `/shelter`, `/tasks` folders).
- [ ] `sam validate --lint --template-file infra/template.yaml` passes.
- [ ] `docker compose config` is valid; only DynamoDB Local is defined.
- [ ] `.gitignore` covers `node_modules`, `.next`, `out`, `dist`, `.aws-sam`, `.env`, `.env.local`; `.env.example` files are tracked.
- [ ] No secrets, account IDs, or credentials anywhere in git.
- [ ] Initial commit made.

## Handoff to Part 02

- `@grace/contracts` and `@grace/domain` exist with Vitest and `typecheck` scripts.
- `pnpm test` at root runs workspace tests.
- Nothing in `@grace/domain` imports AWS, React, or Next.
