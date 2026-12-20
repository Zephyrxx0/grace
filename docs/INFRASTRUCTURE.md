# Grace — Infrastructure & Deployment (MVP)

[← README](README.md) · v2.0 MVP

## 1. AWS services

| Service | Use | Notes |
|---|---|---|
| AWS Amplify Hosting | Next.js web app | One branch/app, HTTPS, env vars |
| API Gateway HTTP API | Public API | CORS allowlist, one Lambda integration |
| AWS Lambda | Single TypeScript API + allocator | Node.js 22 runtime, ~512 MB, ~20s timeout |
| Amazon DynamoDB | One table `grace` | On-demand, single-table, conditional writes/transactions |
| Amazon CloudWatch | Lambda/API logs, basic alarms | 7-day retention for demo |

**Not used in MVP:** Cognito, S3, SQS, DynamoDB Streams, EventBridge/Scheduler, ECR, Python/OR-Tools containers, SNS/SES, Bedrock or any AI provider. No VPC, NAT, RDS, EC2, ECS, or Kubernetes.

Single region (e.g., `ap-south-1` or another supported region); no cross-region state.

## 2. Topology

```text
User browser
  └─ Amplify Hosting (Next.js App Router, HTTPS)
       └─ fetch NEXT_PUBLIC_API_BASE_URL
API Gateway HTTP API (CORS exact origin)
  └─ Lambda function (Node 22, TS bundle)
       └─ DynamoDB table `grace`
```

- The Lambda holds the only AWS data credentials; the browser never talks to DynamoDB.
- All routes live under `/v1`; use an HTTP API proxy integration for `/v1/{proxy+}` or equivalent explicit routes.
- No VPC needed. Lambda egress to DynamoDB is via the AWS service endpoint.

## 3. SAM resources (`infra/template.yaml`)

Illustrative shape; exact names/parameters can differ.

- `AWS::Serverless::HttpApi`
  - `CorsConfiguration`: `AllowOrigins: [<AllowedOrigin>]`, `AllowHeaders: [Content-Type, Authorization]`, `AllowMethods: [GET, POST, PATCH, OPTIONS]`, `AllowCredentials: false`, `MaxAge: 600`.
  - Throttling: low demo defaults (e.g., rate 10, burst 20) or account defaults.
- `AWS::Serverless::Function` (`ApiFunction`)
  - Runtime `nodejs22.x`; handler from the bundled `apps/api/dist/handler.handler`.
  - Memory ~512 MB; timeout ~20s.
  - Environment: `TABLE_NAME`, `APP_ENV=demo`, `DEMO_MODE=true`, `SESSION_SECRET` (NoEcho parameter), `ALLOWED_ORIGIN`.
  - Event: HTTP API proxy for `/v1/{proxy+}` (verify root/health path in smoke test).
  - Reserved concurrency optional (e.g., 5) to cap cost/abuse.
- `AWS::DynamoDB::Table` (`GraceTable`)
  - `PK` (String) hash key, `SK` (String) range key; `BillingMode: PAY_PER_REQUEST`.
  - `SSESpecification: { SSEEnabled: true }`.
  - No GSIs, no streams in MVP. Point-in-time recovery optional; if enabled, note the small cost.
- `AWS::IAM::Role` / SAM-generated execution role
  - Logs: `logs:CreateLogStream`, `logs:PutLogEvents` on the function's log group.
  - DynamoDB: `GetItem`, `Query`, `PutItem`, `UpdateItem`, `DeleteItem` (seed/reset only, not API), `TransactWriteItems`, `DescribeTable` on the table ARN. No wildcard resources.
  - No S3/SQS/Cognito permissions.
- Outputs: `ApiBaseUrl`, `TableName`, `WebAllowedOrigin` (or document manually setting Amplify env).

No `AWS::Serverless::Layer` or extra functions needed.

## 4. Configuration

`apps/web/.env.example` (public values only):

```dotenv
NEXT_PUBLIC_API_BASE_URL=https://example.execute-api.ap-south-1.amazonaws.com
NEXT_PUBLIC_DEMO_MODE=true
```

`apps/api/.env.example` (local only; deployed values come from SAM):

```dotenv
APP_ENV=local
DEMO_MODE=true
TABLE_NAME=grace
SESSION_SECRET=local-demo-secret-change-me-32-chars-min
ALLOWED_ORIGIN=http://localhost:3000
DYNAMODB_ENDPOINT=http://localhost:8000
AWS_REGION=ap-south-1
```

- `SESSION_SECRET`: at least 32 random characters; generated for deploy and stored only in Lambda env/secret parameter. Never `NEXT_PUBLIC_`, never committed.
- `DEMO_MODE=true` exposes persona sign-in. If false, sign-in routes return 404/403; production identity is future work.
- CORS exact origin: Amplify URL (and `http://localhost:3000` for local). No wildcard with credentials.
- Validate config at Lambda cold start; fail fast if `TABLE_NAME`/`SESSION_SECRET` missing.

## 5. Local development

Prerequisites: Node 22, pnpm, Docker (for DynamoDB Local) or an AWS demo table for integration tests. No Python/uv needed.

```bash
pnpm install
docker compose up -d dynamodb          # optional local table
pnpm seed:local                        # create table + seed fixture in DynamoDB Local
pnpm dev:api                           # run API Lambda handler locally on :4000
pnpm dev:web                           # Next.js on :3000 with NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
pnpm test                              # Vitest domain/contract tests
```

Implementation choices for local API: a small Node HTTP adapter that invokes the same Lambda handler, or `sam local start-api`. Keep the handler framework-agnostic (event/response mapping separated from domain).

Local seed/reset:
- `scripts/seed.ts` creates the table if missing (DynamoDB Local) or verifies it, then writes the fixture from [DATA_MODEL.md](DATA_MODEL.md).
- `scripts/reset.ts` deletes only `PK = CAMPAIGN#winter-demo` items and reseeds.
- Both refuse to run when `APP_ENV=production`; never expose reset as an API route.

## 6. Deployment sequence

Illustrative (verify actual commands/versions during build):

```bash
# 1. Build and test
pnpm install --frozen-lockfile
pnpm test
pnpm --filter @grace/web build
pnpm --filter @grace/api build

# 2. Backend
sam validate --lint --template-file infra/template.yaml
sam build --template-file infra/template.yaml
sam deploy --guided \
  --stack-name grace-mvp \
  --region ap-south-1 \
  --parameter-overrides AllowedOrigin=https://<amplify-domain> SessionSecret=<random-32+>

# 3. Seed the deployed demo table (authorized developer credentials; demo only)
TABLE_NAME=<stack output> AWS_REGION=ap-south-1 APP_ENV=demo pnpm seed:demo

# 4. Web
# Connect repository/branch to Amplify; app root apps/web; set env:
#   NEXT_PUBLIC_API_BASE_URL=<stack output ApiBaseUrl>
#   NEXT_PUBLIC_DEMO_MODE=true
# Build: pnpm --filter @grace/web build (from monorepo root)
```

- Pin Node/Next versions after a smoke deployment; do not rely on `latest` in CI.
- Amplify must serve App Router routes correctly on direct refresh; smoke `/`, `/board`, `/shelter`, `/tasks`.
- Update `AllowedOrigin` to the real Amplify domain and redeploy backend; CORS mismatch is the most common demo failure.
- Verify persona sign-in, board read, plan generation/approval, claim/pickup/receipt against the deployed stack. Record evidence.

## 7. Security and data protection

- Synthetic data only; no real names, addresses, phone numbers, or beneficiary records.
- Signed demo tokens: HMAC secret in Lambda env; expiry; verify signature, role, shelter ownership. Token in `sessionStorage`, not URL or logs.
- No public reset/seed endpoint. Seed/reset scripts are developer-run and check `APP_ENV`.
- Least-privilege Lambda role; no `Action:*`/`Resource:*`.
- DynamoDB encryption at rest (AWS-owned key); HTTPS in transit; API CORS exact origin.
- Logs: request id, route, status, error code, duration; never log tokens or full request bodies.
- CloudWatch log retention 7 days; delete demo stack/resources after submission if no longer needed.
- Budget alert recommended (e.g., a small monthly threshold) and Lambda concurrency cap; budgets notify, they do not hard-cap spend.

## 8. Cost and teardown

Expected demo usage is small (Amplify hosting + a handful of Lambda/DynamoDB requests; on-demand billing). There is no guaranteed zero-cost deployment; verify current AWS pricing and account credits before deploying. Avoid polling too frequently when tabs are hidden; cap Lambda concurrency.

Teardown:

```bash
sam delete --stack-name grace-mvp --region ap-south-1
# Delete the Amplify app/branch if not needed.
```

Verify CloudFormation removed the table, function, API, log groups, and IAM role; check billing. Do not delete unrelated account resources.

## 9. Production gates (not MVP)

Real identity and role administration, tenant isolation, persisted idempotency, audit retention, data-processing agreements, privacy review, load testing, backups/PITR, incident response, and partner validation are required before any real-world use. The demo must not claim production readiness.
