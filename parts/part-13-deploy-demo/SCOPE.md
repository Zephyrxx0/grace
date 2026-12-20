# Part 13 — Deploy, Seed & Demo Evidence

[← Parts index](../README.md) · Prev: [Part 12](../part-12-operational-visuals/SCOPE.md)

## Goal

Deploy the complete, verified local product on AWS — Amplify Hosting → API Gateway HTTP API → Lambda → DynamoDB — seed the deployed table, smoke-test the real flow, and prepare truthful submission evidence and a ≤3-minute demo.

## Depends on

Parts 10–12 (lived-in fixture, consequence/history UI, operational visuals and mobile navigation), plus:

- AWS credentials with permission to create the stack and an S3 location for SAM artifacts (`--resolve-s3`).
- AWS SAM CLI, AWS CLI, Amplify Hosting access, Node 22, pnpm, and Docker for the final local test pass.

## In scope

### Preflight and deployment

- Run frozen install, typecheck, unit and integration tests, API/web builds, and `sam validate --lint`.
- Deploy backend stack, configure exact Amplify CORS origin, build static web output with the deployed API URL, and verify direct route loads.
- Seed only the deployed demo table through `pnpm seed:demo`; never seed production or use a local endpoint.
- Confirm the seeded table has **19 items**: 1 meta + 2 points + 3 shelters + 4 stock + 5 needs + 4 opening movements.

### Deployed smoke and evidence

- Validate persona sign-in, board counts/revision, non-empty opening activity, proposal/approval, claim race, pickup, mid-route need change, cancel/replan, partial receipt, and resolve.
- Capture test output and redacted screenshots/stack evidence in `docs/evidence/`.
- Show the synthetic banner and explicitly state that the opening ledger and all fixture people, stock, locations, routes, and distances are synthetic.
- Verify evidence and demo never imply real donations, deliveries, impact, or deployment features that remain deferred.

### README and handoff

- Create/update root `README.md` with quickstart, architecture, actual shipped scope, deferred scope, deployment configuration, demo/evidence links, limitations/security, and honest AI-tool disclosure.
- Link current docs under `docs/` (not a nonexistent `docs-mvp/` directory).
- Document cleanup/teardown without deleting unrelated resources.

## Out of scope

- New product features. Only release-blocking defects discovered in smoke testing may be fixed; redeploy and rerun affected checks afterward.
- Cognito/real auth, custom domains, CI/CD, monitoring dashboards, budget alerts, multi-region, PITR, or deferred roadmap items.
- Publishing real personal data, credentials, account IDs, tokens, or unredacted ARNs.

## Manual acceptance

1. Final local preflight passes: `pnpm -r typecheck`, `pnpm test`, `pnpm test:integration`, API/web builds, and SAM lint validation.
2. Backend health route reports demo mode; Amplify directly serves `/`, `/board/`, `/shelter/`, and `/tasks/`; CORS allows only configured origins.
3. A fresh seed has revision 1, 19 items, 2 points, 3 shelters, 5 needs, 4 opening `RECEIVE_STOCK` movements, unchanged stock totals (blankets 120, jackets 30), and non-empty activity with staggered opening timestamps.
4. The full deployed workflow succeeds, including concurrent claim safety and unresolved custody accounting.
5. `SYNTHETIC DEMO` remains visible in all screenshots and the video. Text calls fixture distances one-way synthetic proxies and never implies geographic routing.
6. Root README and evidence index links resolve, shipped/deferred claims are accurate, and secrets/account IDs/PII are absent.
7. The recorded video is strictly shorter than 3:00 and shows the deployed build.

## Exit checklist

- [ ] Final local test/build/validation pass is green.
- [ ] Backend and Amplify deployment are verified end-to-end with exact CORS origin.
- [ ] Deployed table is freshly seeded with 19 items and four opening ledger rows.
- [ ] Full demo flow and deployed auth/ownership checks pass.
- [ ] Redacted evidence is indexed in `docs/evidence/`.
- [ ] Root README accurately describes shipped features, deferred features, security limits, synthetic data, and AI tools.
- [ ] Video is <3:00 and matches the frozen deployed build.
- [ ] Teardown is documented and only targets this deployment.
- [ ] Final commit is tagged/pushed and submission rules are checked.
