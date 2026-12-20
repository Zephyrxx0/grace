# Part 01 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Repo root

Create / verify:

```text
.
├── .gitignore
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── docker-compose.yml
├── apps/
│   ├── api/          # @grace/api
│   └── web/          # @grace/web
├── packages/
│   ├── contracts/    # @grace/contracts
│   └── domain/       # @grace/domain
└── infra/
    ├── template.yaml
    └── samconfig.example.toml
```

1. `git init` (if not already a repo) and add `.gitignore`:
   ```gitignore
   node_modules/
   .pnpm-store/
   .next/
   out/
   dist/
   .aws-sam/
   .env
   .env.local
   .env.*.local
   !.env.example
   samconfig.toml
   *.zip
   *.tsbuildinfo
   coverage/
   ```
2. `pnpm-workspace.yaml`:
   ```yaml
   packages:
     - apps/*
     - packages/*
   ```
3. Root `package.json` (private, `"packageManager": "pnpm@<current>"`):
   - scripts added incrementally: `test` = `pnpm -r --if-present test`; `typecheck` = `pnpm -r --if-present typecheck`; `build` = build api then web; `dev:web` = `pnpm --filter @grace/web dev`; `dev:api` added in part 04; `test:integration` added in part 03; `seed:local` / `reset:local` / `seed:demo` added in part 03.
   - Later `local` scripts that need env load from `apps/api/.env` using Node's flag: `node --env-file-if-exists=apps/api/.env --import tsx <script>`. (`seed:demo` must **not** load `.env`; see Parts 03/13.)
4. `tsconfig.base.json`:
   ```json
   {
     "compilerOptions": {
       "target": "ES2022",
       "lib": ["ES2022"],
       "module": "ESNext",
       "moduleResolution": "Bundler",
       "strict": true,
       "noUncheckedIndexedAccess": true,
       "noImplicitOverride": true,
       "esModuleInterop": true,
       "forceConsistentCasingInFileNames": true,
       "isolatedModules": true,
       "resolveJsonModule": true,
       "skipLibCheck": true,
       "noEmit": true
     }
   }
   ```

## Step 2 — Workspace packages (`packages/contracts`, `packages/domain`)

For each package:
- `package.json`: `"name": "@grace/contracts"` / `"@grace/domain"`, `"type": "module"`, `"private": true`, `"exports": { ".": "./src/index.ts" }`, scripts `test: vitest run`, `typecheck: tsc --noEmit`.
- `tsconfig.json`: `{ "extends": "../../tsconfig.base.json", "include": ["src", "test"] }`.
- Add `vitest` as root devDependency (or per package) and a `vitest.config.ts` if needed; defaults find `test/**/*.test.ts`.
- `contracts/src/index.ts`: export a placeholder const/type.
- `domain/src/index.ts`: export a placeholder const/type.
- One smoke test in each (`expect(true).toBe(true)` or checking the placeholder export).

Dependencies between packages: domain may import contracts via `"@grace/contracts": "workspace:*"` (add in part 02 when needed).

## Step 3 — `apps/api` skeleton

- `package.json` (`@grace/api`, `"type": "module"`):
  - runtime deps added later (part 03: `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`; part 04: `zod` is via contracts, `@grace/contracts`, `@grace/domain` workspace links).
  - dev deps: `esbuild`, `tsx`, `vitest`, `typescript` (root is fine to hoist).
  - scripts:
    - `"build": "esbuild src/handler.ts --bundle --platform=node --target=node22 --format=cjs --outfile=dist/handler.js"`
    - `"typecheck": "tsc --noEmit"`
    - `"test": "vitest run --passWithNoTests"` (real unit tests added later; integration tests use their own script from part 03)
    - `"dev": "node --env-file-if-exists=.env --import tsx src/local-server.ts"` (local-server created in part 04; harmless before then)
- `tsconfig.json` extends base, `include: ["src", "test"]`, `types: ["node"]`.
- `src/handler.ts` stub:
  ```ts
  import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda'; // or plain types
  export const handler = async (_event: unknown): Promise<{ statusCode: number; headers: Record<string,string>; body: string }> => ({
    statusCode: 404,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found' } }),
  });
  ```
  No routing, no body parsing, no auth yet.
- Verify `dist/handler.js` is CJS (`require(...)`), because the Lambda deployment zip contains only `handler.js` and no `package.json`.

## Step 4 — `apps/web` skeleton

Create manually or with the current `create-next-app` (App Router, TS, Tailwind, ESLint, src dir optional). Then ensure:
- `next.config.ts`:
  ```ts
  import type { NextConfig } from 'next';
  const nextConfig: NextConfig = {
    output: 'export',
    trailingSlash: true,
    transpilePackages: ['@grace/contracts', '@grace/domain'],
  };
  export default nextConfig;
  ```
- Tailwind set up for the installed major version (v4 uses `@import "tailwindcss";` in `app/globals.css` + `@tailwindcss/postcss`; check current docs before writing).
- Root layout `app/layout.tsx` with metadata title "Grace — Blanket Run (Synthetic Demo)" and a simple synthetic-demo `<div>` banner.
- Placeholder pages `app/page.tsx`, `app/board/page.tsx`, `app/shelter/page.tsx`, `app/tasks/page.tsx` each rendering a heading and "Synthetic demo — no real people, stock or locations." No data fetching.
- Package name `@grace/web`, scripts `dev`, `build`, `start`, `typecheck: tsc --noEmit`, `test: vitest run --passWithNoTests`.
- `apps/web/.env.example`:
  ```dotenv
  NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
  NEXT_PUBLIC_DEMO_MODE=true
  ```
- The API base URL is read from `process.env.NEXT_PUBLIC_API_BASE_URL` only; never a secret.

## Step 5 — `apps/api/.env.example`

```dotenv
APP_ENV=local
DEMO_MODE=true
TABLE_NAME=grace
SESSION_SECRET=local-demo-secret-change-me-0123456789
ALLOWED_ORIGIN=http://localhost:3000
DYNAMODB_ENDPOINT=http://localhost:8000
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=local
AWS_SECRET_ACCESS_KEY=local
```

Note: dummy AWS creds are only for DynamoDB Local. Real values come from Lambda env deployed by SAM. `SESSION_SECRET` must be at least 32 chars; the example is fake.

## Step 6 — `docker-compose.yml`

```yaml
services:
  dynamodb:
    image: amazon/dynamodb-local:latest
    command: "-jar DynamoDBLocal.jar -sharedDb -dbPath /home/dynamodblocal/data"
    ports:
      - "8000:8000"
    volumes:
      - dynamodb-data:/home/dynamodblocal/data
volumes:
  dynamodb-data: {}
```

Start: `docker compose up -d dynamodb`. Verify with any AWS CLI/SDK call later (part 03).

## Step 7 — `infra/template.yaml`

Write the full skeleton now so deployment shape is settled:

```yaml
AWSTemplateFormatVersion: '2010-09-09'
Transform: AWS::Serverless-2016-10-31
Description: Grace MVP — Blanket Run (synthetic demo)

Parameters:
  AllowedOrigin:
    Type: String
    Default: http://localhost:3000
  SessionSecret:
    Type: String
    NoEcho: true
    MinLength: 32
  DemoMode:
    Type: String
    Default: 'true'
    AllowedValues: ['true', 'false']

Globals:
  Function:
    Runtime: nodejs22.x
    Handler: handler.handler
    Timeout: 20
    MemorySize: 512
    Architectures: [arm64]

Resources:
  GraceTable:
    Type: AWS::DynamoDB::Table
    Properties:
      BillingMode: PAY_PER_REQUEST
      AttributeDefinitions:
        - AttributeName: PK
          AttributeType: S
        - AttributeName: SK
          AttributeType: S
      KeySchema:
        - AttributeName: PK
          KeyType: HASH
        - AttributeName: SK
          KeyType: RANGE
      SSESpecification:
        SSEEnabled: true

  ApiFunction:
    Type: AWS::Serverless::Function
    Properties:
      CodeUri: ../apps/api/dist
      Handler: handler.handler
      Environment:
        Variables:
          TABLE_NAME: !Ref GraceTable
          APP_ENV: demo
          DEMO_MODE: !Ref DemoMode
          SESSION_SECRET: !Ref SessionSecret
          ALLOWED_ORIGIN: !Ref AllowedOrigin
      Policies:
        - Statement:
            - Effect: Allow
              Action:
                - dynamodb:GetItem
                - dynamodb:Query
                - dynamodb:PutItem
                - dynamodb:UpdateItem
                - dynamodb:TransactWriteItems
              Resource: !GetAtt GraceTable.Arn
      Events:
        Api:
          Type: HttpApi
          Properties:
            ApiId: !Ref GraceHttpApi
            Path: /v1/{proxy+}
            Method: ANY

  GraceHttpApi:
    Type: AWS::Serverless::HttpApi
    Properties:
      CorsConfiguration:
        AllowOrigins:
          - !Ref AllowedOrigin
        AllowHeaders:
          - content-type
          - authorization
        AllowMethods:
          - GET
          - POST
          - PATCH
          - OPTIONS
        AllowCredentials: false
        MaxAge: '600'

  ApiFunctionLogGroup:
    Type: AWS::Logs::LogGroup
    Properties:
      LogGroupName: !Sub '/aws/lambda/${ApiFunction}'
      RetentionInDays: 7

Outputs:
  ApiBaseUrl:
    Value: !Sub 'https://${GraceHttpApi}.execute-api.${AWS::Region}.amazonaws.com'
  TableName:
    Value: !Ref GraceTable
  HttpApiId:
    Value: !Ref GraceHttpApi
```

Notes:
- `CodeUri` is relative to `infra/`, so `../apps/api/dist` resolves to the bundled `handler.js`.
- `/v1/health` and all other `/v1/...` paths are covered by the proxy route; `/v1` exact is not used.
- Don't configure throttling/ReservedConcurrency now; add only if demo abuse is a concern (polling every 7s is fine).
- `infra/samconfig.example.toml`: example stack name `grace-mvp`, region `ap-south-1`; **never** put the real `SessionSecret` in a committed samconfig. Deploy command in part 10 passes parameters inline.

## Step 8 — Verify and commit

```bash
pnpm install
pnpm -r test
pnpm -r typecheck
pnpm --filter @grace/api build
pnpm --filter @grace/web build
sam validate --lint --template-file infra/template.yaml
docker compose config
git add -A
git commit -m "chore: monorepo foundation, tooling, SAM skeleton"
```

## Pitfalls

- **Lambda format:** bundle to CJS (`--format=cjs`) and output `.js`; the SAM zip has no `package.json` so `.js` is loaded as CJS.
- **`CodeUri` relative path:** relative to `infra/template.yaml`, not the repo root.
- **Next static export:** all four pages must be statically exportable — no route handlers, no server actions, no dynamic APIs. `trailingSlash: true` makes Amplify serve `/board` from `board/index.html` later.
- **Tailwind version:** v4 uses CSS-first config; don't add a `tailwind.config.js` unless the installed version requires it.
- **Workspace TS source:** `@grace/contracts` and `@grace/domain` export `.ts` directly. Vitest, tsx, esbuild, and Next (`transpilePackages`) all compile it; `tsc --noEmit` typechecks it. Do not add a separate build step for those packages.
- **No AWS CLI installs here:** `docker compose` is enough for local; `sam` CLI is needed for validation/deploy (install or confirm already present before this step).
