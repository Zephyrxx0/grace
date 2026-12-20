# Part 04 — API: Auth, Routing & Read Endpoints

[← Parts index](../README.md) · Prev: [Part 03](../part-03-data/SCOPE.md) · Next: [Part 05](../part-05-api-planning/SCOPE.md)

## Goal

A real HTTP API in the Lambda handler: request parsing, response envelopes, error mapping, HMAC demo-session tokens, role/ownership checks, and the read endpoints — plus a local Node adapter so the web app and `curl` can use it before deploying.

## Depends on

Part 03 (`Repository`, `views.ts`, `AppError`, `config.ts`, seed).

## In scope

### Files

```text
apps/api/src/
  http.ts            # HttpRequest/HttpResponse, envelope helpers, AppError -> status mapping
  router.ts          # route table (method + path pattern -> handler)
  handler.ts         # Lambda adapter (API Gateway HTTP API v2 event) -> handleRequest
  local-server.ts    # node:http adapter on PORT (default 4000) -> handleRequest, local CORS
  auth/session.ts    # issueToken / verifyToken (HMAC-SHA256)
  auth/bearer.ts     # parse Authorization header -> Actor (or UNAUTHENTICATED)
  routes/session.ts  # health, personas, session, logout
  routes/reads.ts    # board, shelter, volunteer/tasks, activity
apps/api/test/
  auth.test.ts       # unit: token sign/verify/expiry/tamper
  reads.test.ts      # handler-level tests against DynamoDB Local (grace-test)
```

- Add dependencies: `@grace/contracts`, `@grace/domain` (workspace:*); `zod` comes via contracts.
- `apps/api/src/handler.ts` replaces the Part 01 stub. Keep `export const handler` as the Lambda entry.
- Remove the temporary `dev:api` placeholder plan; add root script `"dev:api": "pnpm --filter @grace/api dev"` and api script `"dev": "node --env-file-if-exists=.env --import tsx src/local-server.ts"` (env file is `apps/api/.env`, cwd = `apps/api` because pnpm runs the script there).

### HTTP core (`http.ts`)

```ts
export type HttpRequest = { method: 'GET'|'POST'|'PATCH'|'OPTIONS'; path: string; query: Record<string,string|undefined>; headers: Record<string,string|undefined>; rawBody?: string };
export type HttpResponse = { statusCode: number; headers: Record<string,string>; body?: string };
```

- `ok(data, meta)` → `200` `{"data": ..., "meta": {"asOf": now, "revision": meta.revision}}`, `content-type: application/json`. Allow `statusCode` override (201 for `POST /v1/plans`; 204 for logout with empty body).
- Error mapping table (exact from [API_SPECIFICATION](../../docs/API_SPECIFICATION.md#error-codes)):

  | Code | HTTP |
  |---|---|
  | `INVALID_INPUT` | 400 |
  | `UNAUTHENTICATED` | 401 |
  | `FORBIDDEN` | 403 |
  | `NOT_FOUND` | 404 |
  | `STALE_PLAN`, `TASK_ALREADY_CLAIMED`, `INVALID_TRANSITION`, `VERSION_CONFLICT`, `INSUFFICIENT_STOCK`, `DUPLICATE_REQUEST`, `OVER_COMMITTED` | 409 |
  | `PLAN_TOO_LARGE`, `EMPTY_PLAN` | 422 |
  | `INTERNAL_ERROR` | 500 |

  Error body: `{"error":{"code":"...","message":"...","details":{...}}}` (omit `details` if absent). Unknown/exceptions → log message + stack server-side (no body/token), return `500 INTERNAL_ERROR` `"Unexpected error"`.
- `parseJsonBody(req, schema)`: empty body for route without body is allowed only where noted; JSON parse failure or Zod failure → `INVALID_INPUT` (message from first issue, path included; do not echo full body).
- `path` is the request path with trailing slash normalized (`/v1/board/` → `/v1/board`) and without query string.

### Router (`router.ts`)

Simple ordered list of `{method, pattern, handler}`; pattern segments support `:param`; unknown path or method → `NOT_FOUND`.

Public routes (no auth): `GET /v1/health`, `GET /v1/session/personas`, `POST /v1/session`, `POST /v1/session/logout`. Everything else requires a valid Bearer token.

Handler signature: `(ctx: {req, params, query, actor?: Actor, deps: {repo, config, now}}) => Promise<HttpResponse>`.

- Auth: `authenticate(req, config)` → parse `Authorization: Bearer <token>`; missing/malformed/expired/bad signature → `UNAUTHENTICATED`. Verified payload becomes `Actor {sub, role, displayName, shelterId}`.
- Role check helper `requireRole(actor, ...roles)` → `FORBIDDEN` if not allowed. Routes check the role for a fast 403; repo commands re-check (from Part 03).

### Auth (`auth/session.ts`)

- Personas from `PERSONAS` (contracts fixture). `GET /v1/session/personas` returns `{data: PERSONAS.map(p => ({personaId, displayName, role, shelterId}))}` (no token). When `config.demoMode === false` → `NOT_FOUND` (hide endpoint).
- `POST /v1/session` body `{personaId}` (strict): unknown persona → `INVALID_INPUT` (or `NOT_FOUND`; pick `INVALID_INPUT` — document in message). When `demoMode === false` → `NOT_FOUND`. Issues token + returns `{token, persona: {personaId, displayName, role, shelterId}}`.
- Token format: `base64url(JSON payload) + "." + base64url(HMAC-SHA256(secret, payloadB64))`.
  - Payload: `{sub: personaId, role, displayName, shelterId: string|null, iat: epochSeconds, exp: epochSeconds}`; `exp = iat + 8*3600`.
  - Verify: constant-time compare (`crypto.timingSafeEqual` on equal-length buffers), check `exp > nowSec`, validate payload shape with Zod. Any failure → `UNAUTHENTICATED`.
- `POST /v1/session/logout` → `204`, empty body (stateless; client discards token).
- `GET /v1/health` → `200 {"data":{"status":"ok","demoMode":<bool>}}` (no meta needed; harmless to include `meta {asOf, revision: 0}` — keep exactly `{status, demoMode}` and allow `meta` optional for public routes; pick: no meta for health/personas/session).

### Read routes (`routes/reads.ts`)

Each loads `repo.loadCampaign()`, calls the `views.ts` builder, returns `ok(data, {revision: meta.revision})`.

| Route | Role | Response `data` |
|---|---|---|
| `GET /v1/board` | COORDINATOR | `BoardResponse.data` (see Part 03 Step 4) |
| `GET /v1/shelter` | SHELTER | `ShelterResponse.data` for `actor.shelterId` |
| `GET /v1/volunteer/tasks` | VOLUNTEER | `VolunteerTasksResponse.data` for `actor.sub` |
| `GET /v1/activity?limit=50` | COORDINATOR | `{movements: MovementView[]}`; `limit` integer 1..200 default 50; invalid → `INVALID_INPUT` |

### Local server (`local-server.ts`)

- `node:http` server on `process.env.PORT ?? 4000` (bind 127.0.0.1 is fine; default all interfaces okay for local).
- Handles `OPTIONS` preflight: 204 + CORS headers; allowed origin = `config.allowedOrigin` (default `http://localhost:3000`); `Access-Control-Allow-Methods: GET, POST, PATCH, OPTIONS`; `Access-Control-Allow-Headers: content-type, authorization`; no credentials. If request `Origin` header differs from allowed origin, still respond without CORS headers (browser blocks) — do not use `*`.
- Converts Node `IncomingMessage` → `HttpRequest` (URL path/query, headers lowercase, body text with 100 KB limit → `INVALID_INPUT`).
- Adds CORS headers to all responses when origin allowed.
- Logs one line per request: method, path, status, duration ms, request id (never token/body).
- Builds deps: `loadConfig()`, `createDocClient`, `createRepository`, real clock.

### Lambda adapter (`handler.ts`)

- Export `handler = async (event) => handleHttp(reqFromEvent(event))`.
- Event detection: API Gateway HTTP API v2 (`event.rawPath`, `event.requestContext.http.method`, `event.queryStringParameters`, `event.headers`, `event.body`, `event.isBase64Encoded`).
- `deps` built once at module scope (client reuse across invocations). `loadConfig()` failure should throw at cold start (fail fast).
- Response headers include `content-type`; no CORS headers in Lambda responses (API Gateway HTTP API CORS config handles it).

### Tests

`auth.test.ts` (no Dynamo):
- issue → verify round-trip; wrong secret fails; tampered payload fails; tampered signature fails; expired token (`now` injected) fails; malformed strings fail; persona lookup shape.

`reads.test.ts` (DynamoDB Local `grace-test`, seeded):
- Call `handleRequest` directly (no network): construct `HttpRequest` and invoke core pipeline with test deps.
- `GET /v1/health` → 200 `{status:'ok',demoMode:true}`.
- `GET /v1/session/personas` lists 6; `demoMode:false` → 404.
- `POST /v1/session` coordinator → token; verify → actor; unknown persona → 400.
- `GET /v1/board` without token → 401; with volunteer or shelter token → 403; with coordinator → expected fixture numbers (available 120/30, requested 300/35, actionable 300/35, minCoveragePermille 0, 2 points, 3 shelters, 5 needs, no plans, no tasks, 0 activity), `meta.revision` 1.
- `GET /v1/shelter` as shelter-a → only Oak's need(s); no `shelter-b`/`shelter-c` ids anywhere in the JSON; as volunteer/coordinator → 403.
- `GET /v1/volunteer/tasks` as vol-1 → 403 for coordinator; with empty tasks returns `{open:[],mine:[]}`; after repo approve (call repo directly) returns 3 blanket + 3 jacket open tasks with names/distanceKm; after vol-1 claims one, it moves from `open` to `mine` for vol-1 and stays out of vol-2's `mine`.
- `GET /v1/activity?limit=2` → 2 newest, descending; `limit=abc` → 400; wrong role → 403.
- Unknown path → 404 envelope; unknown method on known path → 404.
- Response envelope always `{data, meta:{asOf, revision}}` for private/read routes.

## Out of scope (do NOT build yet)

- Write endpoints (`POST /v1/stock/receive`, needs, plans, tasks) — Parts 05–06. (Return `NOT_FOUND` until then.)
- Web UI, deployment, CORS config verification on AWS.

## Exit checklist

- [ ] `pnpm test` (unit) and `pnpm test:integration` (or `apps/api` handler tests against DynamoDB Local) pass.
- [ ] `pnpm dev:api` serves `/v1/health`, `/v1/session/personas`, `POST /v1/session`, and `/v1/board` with a coordinator token via `curl`.
- [ ] Requests with missing/bad/expired tokens → 401; wrong roles → 403; shelter cross-access impossible by design (role/ownership in repo).
- [ ] Unknown fields in `POST /v1/session` → 400 `INVALID_INPUT`.
- [ ] No token, secret, or body logged.
- [ ] `pnpm --filter @grace/api build` bundles handler with all deps; `sam validate --lint` still passes.
- [ ] Committed.
