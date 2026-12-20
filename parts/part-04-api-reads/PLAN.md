# Part 04 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Config

`apps/api/src/config.ts`:

```ts
export type AppConfig = {
  appEnv: string; demoMode: boolean; tableName: string; sessionSecret: string;
  allowedOrigin: string; dynamodbEndpoint?: string; port: number;
};
export function loadConfig(env = process.env, opts: { requireSessionSecret?: boolean } = {}): AppConfig
```

- Defaults: `APP_ENV=local`, `DEMO_MODE=true`, `ALLOWED_ORIGIN=http://localhost:3000`, `PORT=4000`, region `ap-south-1` (read by client).
- Required: `TABLE_NAME`; `SESSION_SECRET` length ≥ 32 unless `requireSessionSecret === false` (scripts pass false).
- Never print `SESSION_SECRET`.

## Step 2 — HTTP types & helpers (`http.ts`)

```ts
export type HttpRequest = { method: string; path: string; query: Record<string,string|undefined>; headers: Record<string,string|undefined>; rawBody?: string };
export type HttpResponse = { statusCode: number; headers: Record<string,string>; body?: string };
export function json(statusCode: number, payload: unknown): HttpResponse
export function ok(data: unknown, meta: { revision: number; asOf?: string }): HttpResponse
export function errorResponse(err: unknown, log: (entry: object) => void): HttpResponse
```

- `errorResponse`: if `err` is `AppError` or `DomainError`, map code → status via the table in SCOPE, body `{error:{code,message,details?}}`. Otherwise log `{level:'error', message: err.message, stack: err.stack}` and return 500 `INTERNAL_ERROR`.
- `parseBody<T>(rawBody, schema)`: `rawBody` missing/empty → `INVALID_INPUT("Request body is required")`; JSON.parse error → `INVALID_INPUT("Invalid JSON")`; `schema.safeParse` fail → `INVALID_INPUT(issue.message, {path: issue.path.join('.')})`.
- `normalizePath(p)`: strip query if present, collapse duplicate slashes, drop trailing slash unless `/`.

## Step 3 — Tokens (`auth/session.ts`)

```ts
import { createHmac, timingSafeEqual } from 'node:crypto';
const TOKEN_TTL_SECONDS = 8 * 3600;
export type TokenPayload = { sub: string; role: Role; displayName: string; shelterId: string | null; iat: number; exp: number };
export function issueToken(persona: Persona, secret: string, nowSec = Math.floor(Date.now()/1000)): string
export function verifyToken(token: string, secret: string, nowSec = Math.floor(Date.now()/1000)): TokenPayload  // throws AppError UNAUTHENTICATED
```

- `b64url = (buf|string) => Buffer.from(...).toString('base64url')`.
- Signature = `createHmac('sha256', secret).update(payloadPart).digest('base64url')`.
- Verify: split on exactly one `.`; recompute signature; `timingSafeEqual(Buffer.from(sig), Buffer.from(expected))` requires equal length — compare lengths first; decode payload JSON with `JSON.parse` in try/catch; Zod-validate `{sub, role, displayName, shelterId nullable, iat, exp}`; check `exp > nowSec`; reject `iat` far in the future (> nowSec + 60) as tampered.
- `findPersona(personaId)` from `PERSONAS`.

## Step 4 — Bearer middleware (`auth/bearer.ts`)

```ts
export function actorFromRequest(req: HttpRequest, secret: string): Actor
```

- Read `authorization` (lowercase key; also tolerate `Authorization` when constructing local requests).
- Must match `/^Bearer\s+(.+)$/i`; verify token; return `{sub, role, displayName, shelterId}`.
- Any failure → `AppError('UNAUTHENTICATED', 'Sign in required')`.

## Step 5 — Router & handlers (`router.ts`, `routes/*.ts`)

- Route table:
  ```ts
  type Route = { method: string; segments: string[]; handler: RouteHandler };
  // segments like ['v1','session','personas'] or ['v1','tasks',':taskId','claim']
  ```
- `matchRoute(method, path)`: split path into segments, compare literal or capture `:param`; method mismatch → no match → `NOT_FOUND`.
- `handleHttp(req, deps)`: normalize path; route match; if route is public → handler; else `actor = actorFromRequest(req, deps.config.sessionSecret)` then handler. Wrap in try/catch → `errorResponse`.
- `deps` shape:
  ```ts
  export type Deps = { repo: Repository; config: AppConfig; now: () => string; nowSec?: () => number };
  ```
- `routes/session.ts`:
  - `GET /v1/health`: `json(200, {data:{status:'ok', demoMode: config.demoMode}})`.
  - `GET /v1/session/personas`: if `!demoMode` → `NOT_FOUND`; else `json(200, {data: PERSONAS.map(publicPersona)})`.
  - `POST /v1/session`: if `!demoMode` → `NOT_FOUND`; parse strict `sessionRequest`; find persona else `INVALID_INPUT('Unknown persona')`; issue token; `json(200, {data:{token, persona: publicPersona(p)}})`.
  - `POST /v1/session/logout`: `{statusCode: 204, headers:{}, body: undefined}`.
- `routes/reads.ts`:
  - `GET /v1/board`: `requireRole(actor,'COORDINATOR')`; `snapshot = await repo.loadCampaign()`; `ok(buildBoard(snapshot, PERSONAS, 50), {revision: snapshot.meta.revision})`.
  - `GET /v1/shelter`: `requireRole(actor,'SHELTER')`; `actor.shelterId` must be non-null; `buildShelter(snapshot, PERSONAS, actor.shelterId)`.
  - `GET /v1/volunteer/tasks`: `requireRole(actor,'VOLUNTEER')`; `buildVolunteerTasks(snapshot, PERSONAS, actor.sub)`.
  - `GET /v1/activity`: `requireRole(actor,'COORDINATOR')`; parse `limit` (`Number(query.limit ?? '50')`; must be integer 1..200) else `INVALID_INPUT`; `{movements: buildActivity(snapshot, PERSONAS, limit)}`.
- `asOf` for meta = `deps.now()`; `revision` = snapshot meta revision (or from command result later).

## Step 6 — Local server (`local-server.ts`)

- `const server = http.createServer(async (req, res) => {...})`.
- CORS: `const origin = req.headers.origin; const allowed = origin === config.allowedOrigin;` If `req.method === 'OPTIONS'` → 204 with CORS headers (when allowed) and end.
- Read body with size limit 100_000 bytes → else 400.
- Build `HttpRequest {method, path, query from URLSearchParams, headers (lowercased), rawBody}`.
- `const res = await handleHttp(req, deps)`; set `Access-Control-Allow-Origin: config.allowedOrigin` when `allowed`; `Vary: Origin`; write status/headers/body.
- Log `{method, path, status, ms}` on finish; never headers/body.
- `const deps = {repo: createRepository(...), config, now: () => new Date().toISOString()}`; `server.listen(config.port, () => console.log('API listening on :' + config.port))`.

## Step 7 — Lambda adapter (`handler.ts`)

```ts
import { handleHttp, type HttpRequest, type Deps } from './http';
let deps: Deps | undefined;
function getDeps(): Deps { /* loadConfig(), createDocClient, createRepository, now */ }
export const handler = async (event: unknown): Promise<HttpResponse> => {
  const e = event as APIGatewayProxyEventV2Like;
  const method = e.requestContext?.http?.method ?? e.requestContext?.httpMethod ?? 'GET';
  const rawPath = e.rawPath ?? e.path ?? '/';
  const req: HttpRequest = {
    method, path: rawPath,
    query: e.queryStringParameters ?? {},
    headers: lowercased(e.headers ?? {}),
    rawBody: e.body === undefined || e.body === null ? undefined : (e.isBase64Encoded ? Buffer.from(e.body,'base64').toString('utf8') : e.body),
  };
  return handleHttp(req, getDeps());
};
```

- Keep `@grace/api` bundle small: esbuild resolves the workspace TS sources.

## Step 8 — Tests

- `apps/api/test/auth.test.ts` (vitest unit, no AWS): import `issueToken`/`verifyToken`, fake persona. Cases: valid; wrong secret; flip one char in signature; flip one char in payload (e.g. change role to COORDINATOR); expired (`nowSec + 8*3600 + 1`); `exp` 1 second before boundary still valid; garbage string; missing dot. All rejected cases produce `UNAUTHENTICATED`.
- `apps/api/test/reads.test.ts` (vitest, DynamoDB Local): replicate the integration helper (or export shared helpers from `tests/integration/helpers.ts` and import) to ensure `grace-test` seeded; build `deps` with the test repo and a fixed `now`; call `handleHttp` directly with constructed requests.
  - Helper `request(method, path, {token?, body?, query?})`.
  - Tests as listed in SCOPE (health, personas, session, board fixture, role 401/403, unknown path, activity limit).
  - For volunteer tasks after approval: call `repo.createPlan` + `repo.approvePlan` directly with the coordinator actor, then claim one task as vol-1 via `repo.claimTask`; assert `open` vs `mine` views.
- Keep test files serial (`fileParallelism: false` in integration config applies only to that config; put reads.test.ts in the integration run or share a helper that resets the `grace-test` campaign in `beforeEach`). Simplest: put `reads.test.ts` under `tests/integration/` and let `pnpm test:integration` run it; put only `auth.test.ts` under `apps/api/test` so `pnpm test` stays Dynamo-free.

## Step 9 — Manual smoke

```bash
docker compose up -d dynamodb
pnpm seed:local
pnpm dev:api &
curl -s localhost:4000/v1/health
curl -s localhost:4000/v1/session/personas
TOKEN=$(curl -s -X POST localhost:4000/v1/session -H 'content-type: application/json' -d '{"personaId":"coordinator"}' | jq -r .data.token)
curl -s localhost:4000/v1/board -H "authorization: Bearer $TOKEN" | jq '{rev:.meta.revision, points:(.data.points|length), shelters:(.data.shelters|length), blanks:.data.summaryBySku}'
```

Then `pnpm --filter @grace/api build && sam validate --lint --template-file infra/template.yaml`; commit.

## Pitfalls

- **Header casing:** API Gateway HTTP API v2 lowercases header names; local adapter must lowercase too — always read `req.headers.authorization`.
- **Trailing slash:** normalize paths so `/v1/board/` works; Next static export or curl may send either.
- **No token leakage:** don't echo the Authorization header in logs; don't return the token in errors.
- **Role checks for reads:** `/v1/shelter` is SHELTER-only (coordinator uses `/board`); `/v1/board` and `/v1/activity` are COORDINATOR-only; `/v1/volunteer/tasks` is VOLUNTEER-only. Tests must assert each rejection.
- **`GET /v1/session/personas` and `POST /v1/session` when `DEMO_MODE=false`:** return 404 `NOT_FOUND` (hide the demo surface).
- **Meta revision:** read responses take revision from `meta.revision`; `asOf` from `deps.now()`.
- **`sam validate`:** handler still exports `handler`; `CodeUri` unchanged. No new env vars needed (all already in template).
