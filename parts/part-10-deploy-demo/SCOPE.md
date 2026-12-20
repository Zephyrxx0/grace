# Part 10 — Deploy, Seed & Demo Evidence

[← Parts index](../README.md) · Prev: [Part 09](../part-09-web-mobile/SCOPE.md)

## Goal

Put the complete local product on AWS — Amplify Hosting (Next.js static export) → API Gateway HTTP API → Lambda → DynamoDB — seed the deployed table, smoke-test the real flow, and produce the submission artifacts: root README, evidence, and a ≤3-minute demo video recorded against the deployed build.

## Depends on

Parts 08–09 (full product works locally), plus:

- AWS credentials with permission to create the stack (IAM role, Lambda, HTTP API, DynamoDB table, CloudWatch Logs) and an S3 location for SAM artifacts (use `--resolve-s3`).
- AWS SAM CLI and AWS CLI installed and configured (`aws sts get-caller-identity` works). Amplify Hosting access in the console.
- Node 22, pnpm, Docker for the final local test pass.

## In scope

### 1. Preflight (local frozen build)

- `pnpm install --frozen-lockfile`, `pnpm -r typecheck`, `pnpm test`, `docker compose up -d dynamodb && pnpm test:integration`, `pnpm --filter @grace/api build`, `pnpm --filter @grace/web build`, `sam validate --lint --template-file infra/template.yaml`.
- Secret scan: no `.env`/`.env.local`/`samconfig.toml`/zip artifacts tracked; no `AKIA…`, tokens, or account IDs in tracked files. `.env.example` files contain fakes only.
- Optional: add the 7-day log retention `AWS::Logs::LogGroup` (or confirm it exists) so CloudWatch does not keep logs forever.

### 2. Backend stack (`grace-mvp`)

Deploy `infra/template.yaml` to `ap-south-1` (or chosen region) with:
- `AllowedOrigin` = placeholder `http://localhost:3000` first (the real Amplify origin is not known until the web app exists).
- `SessionSecret` = random ≥ 32 chars generated in the shell (`openssl rand -base64 48`), never written to a tracked file or pasted into evidence.
- `DemoMode=true`.

Capture stack outputs: `ApiBaseUrl`, `TableName`, `HttpApiId`.

### 3. Web on Amplify Hosting

- Build the web app with the real API URL baked in:
  `NEXT_PUBLIC_API_BASE_URL=<ApiBaseUrl> NEXT_PUBLIC_DEMO_MODE=true pnpm --filter @grace/web build`.
- Deploy `apps/web/out` to AWS Amplify Hosting (primary: console **Deploy without Git provider** → upload a zip of the `out` contents; alternative: Git-based Amplify app with app root `apps/web`). Note the Amplify origin `https://<branch>.<app-id>.amplifyapp.com` (scheme + host, no trailing slash).
- Redeploy the backend stack with `AllowedOrigin=<Amplify origin>` (same stack name/region, reusing the same `SessionSecret` if still in shell; a new secret only invalidates old demo tokens). Web rebuild is not needed unless the API URL changed.
- Verify direct loads of `/`, `/board/`, `/shelter/`, `/tasks/` on the Amplify URL.

### 4. Seed deployed table and smoke-test

- `APP_ENV=demo TABLE_NAME=<TableName> AWS_REGION=ap-south-1 [AWS_PROFILE=…] pnpm seed:demo` — no `.env` loaded; guard refuses `production` and rejects `DYNAMODB_ENDPOINT`.
- `curl` smoke: `GET /v1/health`, `GET /v1/session/personas`, `POST /v1/session` (coordinator), `GET /v1/board` → fixture counts, revision 1, 15 seeded items.
- Auth smoke on deployed API: missing token → 401; volunteer token on `/v1/board` → 403; shelter token on peer need PATCH → 403; CORS preflight from the Amplify origin succeeds and another origin gets no allow-origin header.
- Optional deployment-only checks: direct DynamoDB query count (redact account IDs), CloudWatch log inspection (no tokens/bodies; retention 7 days).

### 5. Full deployed flow + evidence

Run the [DEMO](../../DEMO.md) §3 sequence in the browser against the Amplify URL and capture evidence per DEMO §4:

- Initial board (revision 1) with synthetic banner and fixture counts.
- Generated proposal (6 bundles, 24 km, per-shelter explanations, per-SKU metrics) and approved state.
- Two volunteers racing to claim the same Oak blanket bundle: one success, one conflict message + refreshed list; stock unchanged.
- Winner confirms pickup: stock `reserved → inTransit`, activity row.
- Pine shelter raises blankets to 130 + urgent; board/draft shows stale; Oak in-transit untouched; cancel Maple's pre-pickup bundle; regenerate + approve revised plan.
- Oak partial receipt: 35 of 40, remainder not expected → 35 delivered, 5 unresolved, committed 0, actionable 65.
- Coordinator resolves 5 as RETURNED (or LOST); final board + activity ledger rows.
- Test output for conservation, claim race, approval race, partial receipt (from local run is fine; state the command).
- Deployed AWS evidence: Amplify URL, API base URL, DynamoDB table item count, Lambda/API success. **Redact** account IDs, tokens, ARNs/emails you don't want public.

Store selected artifacts in `docs-mvp/evidence/` with an index mapping each file to the demo step; never commit credentials, tokens, account IDs, or PII.

### 6. Root README

Create `README.md` at the repo root covering (checklist in [DEMO](../../DEMO.md#5-readme--submission-checklist)):

- What Grace is (Blanket Run track alignment) + synthetic-demo/prototype disclaimer.
- Deployed URLs: Amplify app, API base (safe), demo video link.
- Architecture diagram/short description: Amplify → API Gateway HTTP API → Lambda → DynamoDB.
- **Shipped** features (only what works/verified) and **not built** (explicitly out of scope; no deferred claims).
- Local quickstart: install, DynamoDB Local, seed/reset, API/web dev servers, tests, builds.
- Environment variables table with fake examples; how deploy parameters are supplied; where seeded data comes from.
- API summary or link to `docs-mvp/API_SPECIFICATION.md`; notes: synthetic data only, demo persona auth (not real auth), limitations, AI coding tools disclosure.
- Teardown commands.

### 7. Demo video (≤ 3 minutes)

- Record the frozen deployed build following [DEMO](../../DEMO.md) §3 timing: 0:00 sign-in/board → 0:25 proposal/approve → 0:55 claim race → 1:20 pickup → 1:40 Pine need change/stale/cancel/regenerate → 2:10 approve revised + Oak partial receipt → 2:35 resolve and final board/activity → 2:50 architecture/synthetic/AI-off close.
- Show the synthetic banner and deployed URL; never show tokens (DevTools storage/network headers), account IDs, or unrelated tabs.
- Upload (unlisted video host / Drive with view access) and link from README; verify duration strictly < 3:00.

## Out of scope

- New product features or fixes beyond bugs found during smoke testing (fix only release blockers and redeploy/re-test).
- Cognito/real auth, custom domains, S3 static hosting alternative, CI/CD pipelines, monitoring dashboards, budget alerts, multi-region, PITR.
- Teardown is optional after evidence is captured; if torn down, the README must still be accurate (video + screenshots remain; note demo URL availability).

## Exit checklist

- [ ] Local preflight green on the final commit: `pnpm -r typecheck`, `pnpm test`, `pnpm test:integration`, both builds, `sam validate --lint`.
- [ ] Backend stack deployed; `GET <ApiBaseUrl>/v1/health` returns `{status:"ok", demoMode:true}`.
- [ ] Amplify URL serves `/`, `/board/`, `/shelter/`, `/tasks/` directly; sign-in works and CORS allows the Amplify origin from the deployed API (other origins rejected).
- [ ] Deployed table seeded with fixture (rev 1); `GET /v1/board` returns fixture counts (points 2, shelters 3, needs 5, blankets available 120 / requested 300, jackets available 30 / requested 35).
- [ ] Full deployed demo sequence succeeds: approve → concurrent claim (one winner) → pickup → Pine need change → cancel + regenerate/approve → Oak partial receipt 35/40 → resolve → final board/activity.
- [ ] Deployed auth checks: missing/invalid token 401, wrong role 403, cross-shelter read/write blocked.
- [ ] Secrets scan clean: no `.env`, `.env.local`, `samconfig.toml`, tokens, AWS keys, or account IDs in git/README/evidence/logs.
- [ ] Root `README.md` complete and truthful; shipped vs not built stated; AI coding tools disclosed; synthetic-data warning visible.
- [ ] Evidence captured in `docs-mvp/evidence/` with index; video ≤ 3:00 recorded against the deployed build and linked in README.
- [ ] Final commit tagged (e.g., `v1.0-mvp`), pushed to public repo; submission form/portal checked against actual event rules and deadline.
- [ ] Teardown steps documented; if stack is deleted after submission, README/video still accurate.
