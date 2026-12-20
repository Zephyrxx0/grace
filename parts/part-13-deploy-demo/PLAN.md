# Part 13 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Final local preflight

```bash
pnpm install --frozen-lockfile
pnpm -r typecheck
pnpm test
docker compose up -d dynamodb
pnpm test:integration
pnpm --filter @grace/api build
pnpm --filter @grace/web build
sam validate --lint --template-file infra/template.yaml
git status --short
```

- Fix failures before deployment. Inspect tracked/untracked files for secrets and build artifacts; do not stage unrelated existing web changes.
- Confirm tests cover the 19-item fixture, exactly four opening movements, non-empty initial activity, stable opening IDs, unchanged stock/need math, and persisted lane distances.
- Verify `docs/evidence/` is the planned evidence location and that root README links use `docs/`.

## Step 2 — Deploy the backend stack

Use environment variables for region/stack/secret; never paste the secret into files, chat, or evidence.

```bash
export AWS_REGION=ap-south-1
export STACK_NAME=grace-mvp
export SESSION_SECRET=$(openssl rand -base64 48 | tr -d '\n')
export PLACEHOLDER_ORIGIN=http://localhost:3000

aws sts get-caller-identity >/dev/null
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

- Capture only safe stack outputs: `ApiBaseUrl`, `TableName`, `HttpApiId`. Do not paste account IDs or ARNs into evidence.
- Confirm `GET "$API_BASE/v1/health"` returns demo mode.

## Step 3 — Build and deploy the web app

```bash
NEXT_PUBLIC_API_BASE_URL="$API_BASE" NEXT_PUBLIC_DEMO_MODE=true pnpm --filter @grace/web build
(cd apps/web/out && zip -r ../grace-web.zip .)
```

- Upload the contents of `apps/web/out` to Amplify Hosting (or use the verified Git-based Amplify configuration).
- Record the Amplify origin as scheme + host, no trailing slash.
- Verify direct `200` loads for `/`, `/board/`, `/shelter/`, and `/tasks/`.

## Step 4 — Set exact CORS and smoke the deployed API

- Redeploy the backend with `AllowedOrigin="$AMPLIFY_ORIGIN"` and the same `SESSION_SECRET`.
- Browser-check preflight and API access from Amplify; a foreign origin must not receive allow-origin.
- Check missing/invalid token → 401, volunteer on board → 403, and cross-shelter write → 403.
- Do not treat curl success as CORS verification.

## Step 5 — Seed the deployed table and verify fixture

```bash
env -u DYNAMODB_ENDPOINT APP_ENV=demo TABLE_NAME="$TABLE_NAME" AWS_REGION="$AWS_REGION" \
  AWS_PROFILE=<your-profile> pnpm seed:demo
```

Expected: 19 items. Verify through the board and, if needed, a safe DynamoDB count query:

- revision 1; points 2; shelters 3; needs 5;
- blankets available 120/requested 300/actionable 300;
- jackets available 30/requested 35/actionable 35;
- activity contains four opening `RECEIVE_STOCK` rows, not an empty state;
- movement times are staggered and precede seeded campaign `asOf`;
- opening ledger deltas explain available stock but did not apply stock a second time.

The `seed:demo` script must run without loading `apps/api/.env`; `APP_ENV=demo` must reject `DYNAMODB_ENDPOINT`.

## Step 6 — Run the full deployed demo and capture evidence

Use the deployed Amplify URL and a clean browser context. Follow the flow from [DEMO](../../docs/DEMO.md) and use actual displayed values rather than hardcoded claims:

1. Sign in as coordinator. Show `SYNTHETIC DEMO`, revision 1, stock/need totals, four opening movement notes, staggered times, and the freshness label.
2. Generate and approve the current proposal. Show the route schematic as an illustrative view, its per-lane one-way synthetic proxy labels, and task/stock/commitment consequences.
3. Have two volunteers claim the same open bundle concurrently. Show one winner and one conflict/refreshed list; stock must not double-move.
4. Confirm pickup and show reserved → in transit.
5. Change Pine's need mid-route; show stale proposal and locked picked-up bundle. Cancel only a pre-pickup bundle, regenerate, and approve.
6. Oak records 35 of 40 with remainder not expected; show 35 delivered, 5 unresolved custody, commitment released, and actionable need reopened.
7. Resolve the 5 as RETURNED or LOST, and show final board/activity.
8. Close with Amplify → API Gateway/Lambda → DynamoDB, the synthetic-data disclaimer, and explicit non-claims about deferred functionality.

Capture selected screenshots and test logs in `docs/evidence/`; add `docs/evidence/README.md` mapping each artifact to a demo step and stating whether it is deployed or local. Redact tokens, account IDs, private URLs, emails, and unrelated tabs. Never present a local mock as AWS evidence.

## Step 7 — Root README

Write/update `/README.md`:

1. Grace — Blanket Run MVP; synthetic prototype disclaimer.
2. Actual deployed URL and <3-minute video link (when available); links to `docs/README.md`, `docs/DEMO.md`, and evidence index.
3. Shipped functionality only: stock/need views, deterministic proposal, approval, volunteer claim/pickup, shelter receipt, cancellation/resolution, activity, polling, and the implemented visual/history details.
4. Not built: real auth/Cognito, maps/geocoding, route optimization, notifications, reports/exports, AI, simulation, offline, and other deferred items.
5. Architecture: Amplify → API Gateway HTTP API → one Lambda → one DynamoDB table.
6. Blanket Run alignment and AWS track tags: **Amplify, Lambda, DynamoDB**.
7. Local quickstart, test/build commands, environment variables with fake examples, and deployed-seed guardrails.
8. Security limitations: demo personas/HMAC tokens, sessionStorage, synthetic data, single-region/table prototype, teardown responsibility.
9. Honest AI coding/review tool disclosure; do not guess or invent tools/models.
10. Teardown steps for this stack and its Amplify app only.

Check every link and claim; do not create a `docs-mvp/` path.

## Step 8 — Freeze and publish the video

- Freeze the verified build before recording; target ~2:40 and hard cap <3:00.
- Start from a clean deployed seed (revision 1, four opening movements, no generated plans/tasks). If the demo table has already been mutated, use the approved delete/redeploy/reseed workflow; never hand-delete arbitrary rows.
- Do not show `.env`, tokens, authorization headers, AWS account menus, private tabs, or shell history containing secrets.
- If code changes after recording, redeploy and re-record affected evidence so the video matches the deployed build.
- Add the verified video link to root README and evidence index.

## Step 9 — Submit and optional teardown

- Confirm public repository access and actual event portal rules/deadline.
- Push the final commit and tag (e.g. `v1.0-mvp`) only after the checks pass.
- Keep deployment alive through judging if appropriate; otherwise delete only this SAM stack and its Amplify app after evidence is safe. Record whether the public URL remains available.

## Pitfalls

- CORS origin must exactly match the Amplify scheme/host; test in a browser after redeploy.
- Static `NEXT_PUBLIC_API_BASE_URL` changes require rebuilding and re-uploading the web output.
- `seed:demo` must not inherit local `.env` endpoint settings.
- Initial board is not empty activity: four synthetic opening stock movements should be visible.
- The 19 count includes four movement items; it does not mean stock is double-counted.
- Route distances are one-way synthetic proxies, not real geography, directions, or a volunteer routing plan.
- Do not stage or overwrite unrelated uncommitted UI work while preparing the deploy commit.
