# Part 10 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Final local preflight

```bash
pnpm install --frozen-lockfile
pnpm -r typecheck
pnpm test
docker compose up -d dynamodb
pnpm test:integration
pnpm --filter @grace/api build      # writes apps/api/dist/handler.js
pnpm --filter @grace/web build      # writes apps/web/out
sam validate --lint --template-file infra/template.yaml

# Hygiene: tracked files must not include secrets or local env/config
git ls-files | grep -E '(^|/)(\.env(\.local)?|samconfig\.toml)$' && echo "FIX: local files tracked" || true
git grep -nE 'AKIA[0-9A-Z]{16}|SESSION_SECRET=[A-Za-z0-9+/=]{24,}|aws_secret_access_key' -- . ':!*.example' || true
git status --short
```

- Fix any failure before deploying. Confirm `.gitignore` covers `.aws-sam/`, `.next/`, `out/`, `dist/`, `node_modules/`, `.env`, `.env.local`, `samconfig.toml`, and `*.zip` (Amplify upload zip).
- Optional template addition: a `LogGroup` with `RetentionInDays: 7` for `/aws/lambda/<ApiFunction>` if not already in `infra/template.yaml`; re-run `sam validate --lint` and commit before deploy.

## Step 2 — Deploy the backend stack

Use environment variables for region/stack/secret; never paste the secret into files, chat, or evidence.

```bash
export AWS_REGION=ap-south-1            # or your chosen region
export STACK_NAME=grace-mvp
export SESSION_SECRET=$(openssl rand -base64 48 | tr -d '\n')
export PLACEHOLDER_ORIGIN=http://localhost:3000

aws sts get-caller-identity >/dev/null  # confirms credentials; don't copy its output into docs

sam deploy \
  --template-file infra/template.yaml \
  --stack-name "$STACK_NAME" \
  --region "$AWS_REGION" \
  --resolve-s3 \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides \
      AllowedOrigin="$PLACEHOLDER_ORIGIN" \
      SessionSecret="$SESSION_SECRET" \
      DemoMode=true
```

- `sam deploy` packages the already-built `../apps/api/dist` (relative to `infra/`) and uploads it to an S3 bucket managed via `--resolve-s3`. If your SAM CLI version refuses a local `CodeUri`, run `sam build --template-file infra/template.yaml` and deploy `.aws-sam/build/template.yaml` with the same flags (the bundled `handler.js` is self-contained CJS).
- `CAPABILITY_IAM` is required because SAM creates the Lambda execution role.
- Capture outputs (safe values; don't copy account IDs into evidence):

```bash
aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$AWS_REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='ApiBaseUrl'||OutputKey=='TableName'||OutputKey=='HttpApiId'].[OutputKey,OutputValue]" \
  --output text
export API_BASE=$(aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$AWS_REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='ApiBaseUrl'].OutputValue" --output text)
export TABLE_NAME=$(aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$AWS_REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='TableName'].OutputValue" --output text)
curl -s "$API_BASE/v1/health"   # {"data":{"status":"ok","demoMode":true}}
```

## Step 3 — Build web with the API URL and deploy to Amplify Hosting

`NEXT_PUBLIC_API_BASE_URL` is compiled into the static bundle, so build with the real stack output:

```bash
NEXT_PUBLIC_API_BASE_URL="$API_BASE" NEXT_PUBLIC_DEMO_MODE=true pnpm --filter @grace/web build
(cd apps/web/out && zip -r ../grace-web.zip .)
```

- `apps/web/grace-web.zip` contains `index.html` at the zip root (not an `out/` parent folder). It is gitignored.
- **Primary deploy (no Git provider):** AWS Console → Amplify → Create new app → **Deploy without Git provider** → app name `grace-mvp`, environment/branch name `main` → upload `grace-web.zip` → Deploy. Note the resulting URL `https://main.<app-id>.amplifyapp.com`; the `AllowedOrigin` is scheme + host with **no trailing slash**.
- **Alternative (Git-based):** connect the public repo, set app root `apps/web`, and configure build in the Amplify console: install from repo root (`cd ../.. && corepack enable && pnpm install --frozen-lockfile`), build `pnpm --filter @grace/web build`, artifact base directory `out` (relative to `apps/web`). Set env vars `NEXT_PUBLIC_API_BASE_URL=$API_BASE` and `NEXT_PUBLIC_DEMO_MODE=true`. (Adjust commands to match Amplify's monorepo build settings; verify the deployed page loads.)

Verify the host serves every route directly:

```bash
export AMPLIFY_ORIGIN="https://main.<app-id>.amplifyapp.com"
for p in / /board/ /shelter/ /tasks/; do
  printf '%s -> ' "$p"; curl -s -o /dev/null -w '%{http_code}\n' "$AMPLIFY_ORIGIN$p"
done
```

## Step 4 — Redeploy backend with the real Amplify origin (CORS)

```bash
sam deploy \
  --template-file infra/template.yaml \
  --stack-name "$STACK_NAME" \
  --region "$AWS_REGION" \
  --resolve-s3 \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides \
      AllowedOrigin="$AMPLIFY_ORIGIN" \
      SessionSecret="$SESSION_SECRET" \
      DemoMode=true
```

- Re-running with the same `AllowedOrigin` value and same parameters yields "no changes" — harmless. If `SESSION_SECRET` was lost (new shell), generating a new one is fine; old tokens become invalid and users sign in again.
- Confirm CORS with the origin and with a wrong origin:

```bash
curl -s -i -X OPTIONS "$API_BASE/v1/board" \
  -H "Origin: $AMPLIFY_ORIGIN" \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: authorization' | grep -iE 'HTTP/|access-control-allow-origin'

curl -s -i -X OPTIONS "$API_BASE/v1/board" \
  -H 'Origin: https://evil.example' \
  -H 'Access-Control-Request-Method: GET' | grep -i 'access-control-allow-origin' || echo "no ACAO for foreign origin (expected)"
```

- HTTP API CORS preflight returns the configured origin only for the allowlisted origin. Do not use `*` or `AllowCredentials: true`.

## Step 5 — Seed deployed table and smoke-test

`seed:demo` must not load `apps/api/.env` and must not have `DYNAMODB_ENDPOINT` set (it rejects that env with `APP_ENV=demo`). Real AWS credentials come from your profile/env:

```bash
env -u DYNAMODB_ENDPOINT APP_ENV=demo TABLE_NAME="$TABLE_NAME" AWS_REGION="$AWS_REGION" \
  AWS_PROFILE=<your-profile> pnpm seed:demo
```

Expected: prints seeded counts (15 items: 1 meta + 2 points + 3 shelters + 4 stock + 5 needs) and exits 0. `pnpm seed:demo` script definition must run `node --import tsx scripts/seed.ts` **without** `--env-file-if-exists`; guard refuses `APP_ENV=production` and refuses `DYNAMODB_ENDPOINT` when `APP_ENV=demo`.

Read smoke:

```bash
curl -s "$API_BASE/v1/session/personas" | jq '.data | length'    # 6
TOKEN=$(curl -s -X POST "$API_BASE/v1/session" -H 'content-type: application/json' \
  -d '{"personaId":"coordinator"}' | jq -r .data.token)
curl -s "$API_BASE/v1/board" -H "authorization: Bearer $TOKEN" \
  | jq '{rev:.meta.revision, points:(.data.points|length), shelters:(.data.shelters|length),
         blanket:(.data.summaryBySku[]|select(.sku=="blanket")|{available,requested,actionable}),
         jacket:(.data.summaryBySku[]|select(.sku=="jacket")|{available,requested,actionable})}'
```

Expected: rev 1, 2 points, 3 shelters, blankets `120/300/300`, jackets `30/35/35`.

Auth checks (safe outputs only):

```bash
VOL_TOKEN=$(curl -s -X POST "$API_BASE/v1/session" -H 'content-type: application/json' -d '{"personaId":"vol-1"}' | jq -r .data.token)
OAK_TOKEN=$(curl -s -X POST "$API_BASE/v1/session" -H 'content-type: application/json' -d '{"personaId":"shelter-a-op"}' | jq -r .data.token)

curl -s -o /dev/null -w 'no token -> %{http_code}\n' "$API_BASE/v1/board"                       # 401
curl -s -o /dev/null -w 'volunteer on board -> %{http_code}\n' "$API_BASE/v1/board" -H "authorization: Bearer $VOL_TOKEN"   # 403
curl -s -o /dev/null -w 'oak edits maple -> %{http_code}\n' "$API_BASE/v1/needs/shelter-b__blanket" \
  -X PATCH -H "authorization: Bearer $OAK_TOKEN" -H 'content-type: application/json' \
  -d '{"requested":50,"expectedVersion":1}'                                                       # 403
```

- DynamoDB sanity (optional; don't paste account IDs):

```bash
AWS_REGION="$AWS_REGION" AWS_PROFILE=<your-profile> aws dynamodb query \
  --table-name "$TABLE_NAME" --select COUNT \
  --key-condition-expression "PK = :pk" \
  --expression-attribute-values '{":pk":{"S":"CAMPAIGN#winter-demo"}}'
```

- CloudWatch logs: open `/aws/lambda/<ApiFunction>` (or query recent log streams); confirm one line per request with route/status/duration and no tokens, authorization headers, or request bodies; confirm retention 7 days.

## Step 6 — Run the full deployed demo flow and capture evidence

Use the Amplify URL in a clean browser profile (or two/three tabs/windows as needed) and follow [DEMO](../../DEMO.md) §3:

1. `/` sign-in as Maya (coordinator) → `/board`: fixture rev 1 numbers, synthetic banner, empty activity.
2. Generate proposal: 6 bundles (3 blanket, 3 jacket), 24 km, per-SKU metrics, per-shelter explanations; approve → 6 OPEN tasks, stock moved to reserved, needs committed, activity `PLAN_APPROVED` rows; note new revision.
3. Open two fresh tabs: sign in as Ravi (`vol-1`) and Sam (`vol-2`) → `/tasks`. Both click **Claim** on the Oak blanket bundle (north→Oak 40) at the same moment. One succeeds; the other shows "Another volunteer just claimed this bundle." / conflict banner and the bundle disappears after refresh; coordinator stock unchanged.
4. Winner (Ravi) confirms pickup → `PICKED_UP`; board after poll shows north blankets reserved −40, in transit +40, activity `PICKUP`.
5. Sign in as Pine (`shelter-c-op`) → `/shelter`: set blankets requested 130 and urgent, Save → actionable 60→90 (committed 40), notice; explanation updates. Coordinator board: existing draft shows **STALE — regenerate** and Approve disabled; Oak in-transit bundle untouched. Cancel Maple's pre-pickup blanket bundle with a reason → south blankets available 40, Maple committed 0. Regenerate (new draft at current revision) and approve revised plan (note: revised proposal includes south→Pine 40 plus remaining jacket/blanket needs as computed).
6. Oak (`shelter-a-op`) → `/shelter`: oak blanket bundle is `PICKED_UP`; receipt form: Received `35` of `40`, Remaining expected? **No** → Confirm receipt. Shows `PARTIALLY_RECEIVED`, 35 delivered, 5 unresolved custody, committed 0, actionable 65.
7. Coordinator board: Resolve Oak bundle's 5 unresolved as `RETURNED` → task unresolved 0, north blankets available +5, activity `RESOLVE_RETURNED`. Show final board + activity.
8. Close: show deployed architecture (Amplify URL, API stack outputs/console screenshot with account ID redacted) and state synthetic data, demo auth, AI features not built.

Capture per [DEMO](../../DEMO.md) §4:
- Screenshots (initial board, proposal, approved tasks, claim conflict, pickup, Pine stale/cancel/regenerate, partial receipt at 360px if possible, resolve, final board + activity, deployed console/outputs redacted).
- Local test output snippets: `pnpm test` summary, `pnpm test:integration` summary (T01–T19, T24, full sequence), `sam validate`.
- Put files in `docs-mvp/evidence/` (e.g., `01-initial-board.png`, `02-proposal.png`, …, `tests-integration.txt`) and write `docs-mvp/evidence/README.md` mapping each to its step + revision/time notes + whether captured local or deployed. Before committing, visually check every image for tokens, URLs with tokens, account IDs, emails, or unrelated tabs.

## Step 7 — Root README

Write `/README.md` (replace any stale scaffold README) with these sections, in this order:

1. **Title + one-liner**: Grace — Blanket Run MVP. Synthetic prototype; no real people, stock, or locations; not production.
2. **Links**: deployed web app (Amplify URL), demo video (≤3 min), `docs-mvp/README.md`, `docs-mvp/DEMO.md`.
3. **What works (shipped)**: stock receipt at collection points, shelter needs + edits, deterministic fair-share + urgent-first proposal with explanations, atomic approval with stale rejection, volunteer claim race safety, pickup, full/partial shelter receipt with unresolved custody, pre-pickup cancel, coordinator resolve, activity ledger, role/ownership enforcement, polling UI.
4. **Not built (out of scope)**: list key deferred items from `docs-mvp/README.md` (Cognito, notifications, maps, solver alternatives, reports, AI, Simulation Lab, imports/exports, offline, etc.) — state clearly they are not part of this submission.
5. **Architecture**: Amplify Hosting (Next.js static export) → API Gateway HTTP API → single Lambda (Node 22) → DynamoDB single table. Note one table name `GraceTable`, single region. Link to `docs-mvp/ARCHITECTURE.md`.
6. **Track alignment**: Blanket Run — stock at collection points, shelter asks, claimed pickups, accurate stock under concurrent claims and mid-route need changes; AWS services: Amplify, Lambda, DynamoDB.
7. **Local quickstart**: prerequisites (Node 22, pnpm, Docker, optional SAM CLI); `pnpm install`; `docker compose up -d dynamodb`; `pnpm seed:local`; `pnpm dev:api` (:4000); `pnpm dev:web` (:3000); `pnpm reset:local`; `curl /v1/health`.
8. **Environment variables**: table of `apps/api/.env` and `apps/web/.env.local` variables with fake example values and notes (`SESSION_SECRET` ≥ 32 chars, generated; `NEXT_PUBLIC_API_BASE_URL` is public/build-time; `DYNAMODB_ENDPOINT` local only; `DEMO_MODE`).
9. **Testing**: `pnpm test`, `pnpm test:integration` (DynamoDB Local), what they cover (links to `docs-mvp/TESTING.md`); result summary from the final run.
10. **Deploying**: concise commands matching Steps 2–5 (parameter overrides with placeholders, no real secret); note frozen deployment parameters. Do not include `$SESSION_SECRET` values, account IDs, or real bucket names.
11. **Demo & evidence**: link to video and `docs-mvp/evidence/README.md`.
12. **Limitations & security**: synthetic data; demo persona sign-in with HMAC tokens (no real identity/Cognito); tokens in `sessionStorage`; stateless logout; no persisted idempotency beyond requestId/state conditions; single region/table; teardown required to stop billing; human decisions remain human-owned.
13. **AI coding tools disclosed**: list the tools/models used to build/review the submission (be honest and specific).
14. **Teardown**: `sam delete --stack-name grace-mvp --region ap-south-1` and delete the Amplify app.

Checklist: no secrets, tokens, AWS account IDs, emails, or misleading claims; all links valid.

## Step 8 — Record and publish the demo video

- Freeze code first (tag `v1.0-mvp` after README + evidence commit; if any bug fix happens after recording, redeploy, re-test, re-record).
- **Clean state for recording:** there is no `reset:demo` script and no API reset (by design). The deployed table must be freshly seeded for the recording (rev 1, no tasks, no movements). If the smoke sequence already ran, perform a clean reset by `sam delete` + redeploy + `seed:demo` (deterministic); never hand-delete items in the table.
- Follow [DEMO](../../DEMO.md) §3 with a stopwatch; target ~2:40, hard cap 3:00. Show:
  - synthetic banner at start and deployed URL visible in address bar;
  - board fixture numbers;
  - proposal breakdown + explanations then approve;
  - two-browser claim race (pre-arrange windows/tabs and personas so setup is off-camera);
  - pickup;
  - Pine need change, stale draft, cancel, regenerate + approve;
  - Oak partial receipt 35/40 remainder not expected;
  - resolve + final activity;
  - closing line: "Amplify + API Gateway/Lambda + DynamoDB; synthetic data only; AI features not built."
- Do not show DevTools with tokens, network headers containing Authorization, `.env`, AWS console account menu/account ID, or terminal history with secrets.
- Upload to a video host with view access (e.g., unlisted YouTube/Drive/Loom). Verify the link in a private window and that duration is under 3:00.
- Add the video link to README and `docs-mvp/evidence/README.md`; commit (`docs: submission README, evidence and demo link`); push.

## Step 9 — Submit and optional teardown

- Verify public repo access in a private window; README renders; docs-mvp links resolve; large binaries/zip files are not committed.
- Confirm actual event portal fields/rules/deadline (do not assume); submit repo URL, video URL, deployed URL (if still live).
- Keep the deployment running through judging if budget allows; otherwise teardown after recording and ensure README says the stack was deleted post-recording while video/screenshots remain.
- Teardown (only after evidence + video are safe):

```bash
sam delete --stack-name grace-mvp --region ap-south-1
# Then delete the Amplify app/branch in the Amplify console.
```

- Post-teardown check: CloudFormation stack gone; table/function/API/log groups removed; Amplify app deleted; billing stops; no unrelated resources touched.

## Pitfalls

- **CORS is the #1 failure:** `AllowedOrigin` must exactly match the browser origin (`scheme://host`, no trailing slash, correct branch subdomain). Local web is `http://localhost:3000`; deployed is `https://main.<app-id>.amplifyapp.com`. Re-test after changing either URL. `curl` works regardless of CORS — always verify in the browser console/network.
- **Build-time env in static export:** changing `NEXT_PUBLIC_API_BASE_URL` requires rebuilding and re-uploading the Amplify zip. `NEXT_PUBLIC_DEMO_MODE` is informational; the API's `DEMO_MODE` env is the real switch.
- **Zip layout for manual Amplify deploy:** zip the *contents* of `apps/web/out` so `index.html` is at the root; do not zip the `out` folder itself. Direct route refreshes work via `board/index.html` etc. (from `trailingSlash: true`); test `/board/` and `/shelter/` and `/tasks/`.
- **`seed:demo` env contamination:** never let `apps/api/.env` (with `DYNAMODB_ENDPOINT=http://localhost:8000` and dummy creds) leak into the demo seed. `seed:demo` runs without `--env-file`, requires real `TABLE_NAME`/`AWS_REGION`/credentials, and rejects `DYNAMODB_ENDPOINT`. `scripts/lib/env.ts` refuses `APP_ENV=production`.
- **Token hygiene in terminal recording:** `$TOKEN` in shell variables is fine, but avoid `set -x`, avoid pasting curl output with the token, and never commit shell history/scripts containing tokens. Prefer GUI browser flows for evidence.
- **Reset deployed table for a re-record:** no reset API exists. Fresh `sam delete` + redeploy + seed is the clean reset; do not hand-edit DynamoDB items.
- **SAM artifacts:** `--resolve-s3` manages the artifact bucket; don't commit `.aws-sam/`, `samconfig.toml`, or `grace-web.zip`. `sam delete` does not delete the managed artifact bucket (harmless small storage; remove manually only if you know it's yours).
- **Account IDs in evidence:** CloudFormation/SAM console and CloudWatch ARNs often show the 12-digit account ID and Lambda ARN; crop or blur. Prefer terminal outputs with `--query` selecting only safe fields.
- **Duration:** if the video exceeds 3:00 it may be disqualified. Rehearse once; cut setup clicks and dead time; do not speed up real-time claim race so the evidence stays believable.
- **Freeze:** after recording, avoid code changes. If something must change, redeploy, re-run the deployed smoke, and re-record the affected parts (or the whole video) so the video matches the deployed build.
