# Part 07 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Clean the web scaffold

- Replace Part 01 placeholder pages with real layout:
  - `app/layout.tsx`: `<html lang="en"><body>{children}</body></html>`, metadata title/description; import `globals.css`. Keep root layout server-rendered; each page is a client component (`'use client'`).
  - `globals.css`: `@import "tailwindcss";` plus CSS variables, e.g.:
    ```css
    :root { --bg:#f7f4ee; --ink:#1b2430; --muted:#5b6572; --line:#d9d4c8; --accent:#b45309; --danger:#b91c1c; --ok:#15803d; }
    body { background: var(--bg); color: var(--ink); }
    ```
  - Add `@media (prefers-reduced-motion: reduce)` rule to disable transitions.
- `next.config.ts`: confirm `output: 'export'`, `trailingSlash: true`, `transpilePackages: ['@grace/contracts','@grace/domain']`.
- Add dependencies in `apps/web/package.json`: `@grace/contracts: workspace:*` (and `@grace/domain: workspace:*` if you import math helpers; types-only is fine).

## Step 2 — Lib

### `lib/types.ts`

Re-export from `@grace/contracts`: `BoardResponse`, `PlanView`, `TaskView`, `NeedView`, `StockView`, `MovementView`, `ErrorCode`, `PERSONAS` (no secrets).

### `lib/session.ts`

```ts
export type Session = { token: string; persona: { personaId: string; displayName: string; role: Role; shelterId: string | null } };
const KEY = 'grace.session';
export function getSession(): Session | null   // try/catch JSON.parse; null on server
export function setSession(s: Session): void
export function clearSession(): void
export function homeFor(role: Role): string    // '/board' | '/shelter' | '/tasks'
```

### `lib/api.ts`

```ts
const BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, '');
export class ApiError extends Error { constructor(public code: string, public status: number, message: string, public details?: Record<string, unknown>) { super(message); } }
export async function apiFetch<T>(path: string, opts: { method?: string; body?: unknown; token?: string | null } = {}): Promise<{ data: T; meta?: { asOf: string; revision: number } }>
```

- If `!BASE` throw `ApiError('CONFIG', 0, 'NEXT_PUBLIC_API_BASE_URL is not set')`.
- `fetch(BASE + path, {method, headers, body: JSON.stringify(body)})`; headers include `content-type` only when body present, `authorization` only when token.
- Read text, parse JSON if present; if `!res.ok` throw `ApiError(json.error.code, res.status, json.error.message, json.error.details)`; network errors → `ApiError('NETWORK', 0, 'Cannot reach the server. Check that the API is running.')`.
- Export typed wrappers (optional but nice):
  - `getPersonas()`, `signIn(personaId)`, `getBoard(token)`, `getShelter(token)`, `getVolunteerTasks(token)`, `receiveStock(token, body)`, `createNeed(token, body)`, `patchNeed(token, needId, body)`, `generatePlan(token, body)`, `approvePlan(token, planId, body)`, `claimTask(token, taskId, body)`, `pickupTask`, `receiveTask`, `cancelTask`, `resolveTask`, `getActivity(token, limit)`.
  - All return `{data, meta}`.

### `lib/format.ts`

- `formatPermille(p: number | null): string` → `p === null ? '—' : `${Math.floor(p / 10)}%`` (floor kept consistent with server formula).
- `formatTime(iso: string): string` → `HH:MM:SS` local (or `HH:MM`); `formatClock` for headers.
- `TASK_STATE_LABEL`: OPEN "Open", CLAIMED "Claimed", PICKED_UP "Picked up", PARTIALLY_RECEIVED "Partially received", DELIVERED "Delivered", CANCELLED "Cancelled".
- `formatDeltas(bucketDeltas)` → e.g. `"reserved −40 · available +40"` from non-zero deltas.
- `SKU_LABEL = {blanket:'Blankets', jacket:'Jackets'}` (+ singular for sentences).

### `lib/polling.ts`

Implement `usePoll` exactly as in SCOPE:
- `useRef` for request counter and in-flight flag.
- `useEffect` on `deps` + token presence: initial fetch, interval (7s, only if `document.visibilityState === 'visible'`), listeners `visibilitychange` and `focus` that call refresh when visible.
- Cleanup clears interval and listeners.
- `refresh` sets `loading` only when no data yet, calls fetcher with token, updates `data/lastUpdatedAt`, clears error on success; on `ApiError` with status 401 → `clearSession(); window.location.assign('/')`; else set `error`.

## Step 3 — Shared components

- `DemoBanner`: amber strip: "SYNTHETIC DEMO — no real people, stock or locations." Always rendered (AppShell and sign-in page).
- `AppShell({title, revision, asOf, persona, children})`: header + banner + `<main className="mx-auto max-w-6xl px-4 py-6">{children}</main>`. Header includes persona displayName, role label, "Sign out" button calling `clearSession()` then `router.replace('/')`.
- `StatusBadge({label, tone})`: text label always visible; tones neutral/info/warn/danger/ok.
- `Dialog({open, title, onClose, children, busy})`: native `<dialog>` preferred (`ref.current.showModal()` in effect when open; `close()` on false) with `aria-labelledby`, Escape handling via `onCancel` (preventDefault when busy), click on backdrop ignored (or closes only if not busy). Ensure focus lands on first input: `autoFocus` on first field.
- `ConflictBanner({message, onDismiss, action?})`, `ErrorBanner({message, onRetry})`, `LoadingRows({rows})`, `EmptyState({title, body})`.

## Step 4 — Sign-in page (`app/page.tsx`)

```tsx
'use client';
// state: personas | null, loading, error, signingIn: personaId | null, session
// useEffect: getSession(); getPersonas()
```

- Render: `DemoBanner`, heading "Grace — Winter Blanket Run", sub "Synthetic demo · 20 Dec 2026 · all names, stock and distances are fictional".
- Persona groups: Coordinator, Shelter operators, Volunteers (use hardcoded grouping by role from PERSONAS/API list; show shelter id or name).
- Each persona button: `displayName` + role line; disabled while any sign-in pending; click → `signIn(personaId)` → `setSession({token, persona})` → `router.push(homeFor(persona.role))`.
- If response 404 → message "Demo sign-in is disabled for this deployment."
- If existing session: show "Continue as {displayName}" (link to homeFor) + "Sign out" button (clears). No auto-redirect.
- Persona shelter display names: map `shelterId` → `PERSONAS`? Shelter names live on board; simplest: the session response persona has role/shelterId; for the sign-in card, hardcode a UI label map `shelter-a → Oak Shelter`, etc. (or fetch nothing). Keep label map in `lib/format.ts`.

## Step 5 — Board page (`app/board/page.tsx`)

- `const session = getSession()` once on mount; if no session or role ≠ COORDINATOR → `useEffect` redirect `/` and render nothing/loading. To avoid hydration mismatch with static export: read session only inside `useEffect` state (`const [session, setSessionState] = useState<Session|null|undefined>(undefined)`; `undefined` = checking → show `LoadingRows`).
- `const board = usePoll(t => getBoard(t).then(r => r.data), [token])` — only call when session ready (pass fetcher that throws if no token or use conditional hook: `usePoll<BoardResponse['data'] | null>(...)` with deps `[token]`; if `!token` return null). Keep hook always mounted; return `null` data until token present.
- Local UI state: `receiveOpen`, `editNeed: NeedView | null`, `banner: {kind:'ok'|'conflict'|'error', message} | null`, `notice: string | null`.
- Sections:
  1. `MetricStrip`: grid of cards, one per SKU: title `SKU_LABEL[sku]`; rows: "Available {n}", "Reserved {n}", "In transit {n}", "Delivered {n}", "Requested {n}", "Committed {n}", "Unmet {n}", "Coverage {formatPermille(minCoveragePermille)}". Note under strip: "Unmet = actionable need (requested − delivered − committed, floored at 0)."
  2. Points: section header "Collection points" + button "Receive donation" (opens dialog with board points/skus). `StockTable` renders each point as a card with a table: columns SKU, Available, Reserved, In transit, Delivered, Lost, Updated? (skip version in UI; show version only in tooltip/title not required). At `<sm`, make table horizontally scrollable (`overflow-x-auto`) or stacked rows.
  3. Shelters & needs: `NeedTable` — columns Shelter, SKU, Requested, Delivered, Committed, Actionable, Flags, Updated, action "Edit". Flags: `Urgent` badge (only when `urgent`), `Over-committed` badge (danger) when `overCommitted`. `aria-label` on Edit: `Edit {shelterName} {sku} need`.
  4. Placeholder blocks for Proposal and Tasks: `<section aria-label="Proposal"><h2>Proposal</h2><p>The proposal panel is added in Part 08.</p></section>` and same for Tasks. (Remove in Part 08.)
  5. Activity: `ActivityTable` with columns Time, Event, Movement (formatDeltas + point/shelter/sku/qty), Actor. Map movement type labels: RECEIVE_STOCK "Received stock", PLAN_APPROVED "Plan approved", PICKUP "Picked up", RECEIPT "Shelter receipt", CANCEL "Cancelled", RESOLVE_RETURNED "Resolved: returned", RESOLVE_LOST "Resolved: lost", RESOLVE_DELIVERED "Resolved: delivered".
- Conflict/error handling:
  - Poll error (board) → `ErrorBanner` above sections with Retry (`board.refresh`), keep existing data.
  - `banner` area below header: success note auto-clears after ~4s (or dismissible); conflict banner dismissible.
- Refresh after mutations: call `await board.refresh()`.

### `ReceiveStockDialog`

Props: `{open, onClose, points: {pointId,name}[], token, onDone(message), onConflict(message)}`.

- On open (`useEffect` keyed by `open`): set `requestId = crypto.randomUUID()`, reset fields (pointId = first point, sku = 'blanket', qty = '', reason = '').
- Submit handler: validate qty integer 1..10000 client-side (HTML input `type="number" min=1 max=10000 step=1` + JS check) → `setPending(true)`; call `receiveStock(token, {pointId, sku, quantity, requestId, reason: reason.trim() || undefined})`.
  - Success: `onDone(`+${qty} ${SKU_LABEL[sku].toLowerCase()} received at ${pointName}`)`; call `onClose()`; parent refreshes.
  - `ApiError` `DUPLICATE_REQUEST`: `onConflict('That request was already processed. Board refreshed.')`, close, parent refresh.
  - `ApiError` `VERSION_CONFLICT`: `onConflict('Stock changed while saving. Board refreshed — check the new quantity before retrying.')`, close, parent refresh.
  - Others: show `err.message` inline in dialog; keep open; same requestId retained for retry.
- While pending: disable inputs and submit button ("Saving…"); Escape/backdrop close disabled.

### `EditNeedDialog`

Props: `{need: NeedView, shelterName: string, token, onClose, onDone(notice), onConflict(message)}`.

- On open: requested string from need.requested, urgent from need.urgent, expectedVersion from need.version.
- Submit: send only changed fields plus `expectedVersion` (or send both requested & urgent — sending both is fine and simpler; server treats it as an update of those fields; at least one required). Call `patchNeed(token, need.needId, {...})`.
  - Success: `onDone(impact.newActionable !== impact.previousActionable ? `Actionable changed ${impact.previousActionable} → ${impact.newActionable}. ${impact.note}` : `Saved. ${impact.note}`)`; close; parent refresh. If response `overCommitted` add text "Claimed/promised stock was not removed; review cancellations."
  - `VERSION_CONFLICT`: close, parent refresh, `onConflict('This need was changed by someone else. Board refreshed — review before editing again.')`.
  - `NOT_FOUND`: close, refresh, conflict message.
  - Else inline error.
- Static copy in dialog: "Changing a need does not move stock or cancel tasks. In-transit bundles stay locked."

## Step 6 — Manual verification script

```bash
docker compose up -d dynamodb
pnpm seed:local
pnpm dev:api      # terminal 1
pnpm dev:web      # terminal 2 → http://localhost:3000
```

1. `/` → 6 personas listed; click Maya → `/board`.
2. Board shows blanks: available 120, reserved 0, in transit 0, delivered 0, requested 300, committed 0, unmet 300, coverage 0%; jackets available 30, requested 35, unmet 35.
3. Receive 20 blankets at North Depot → notice "+20 blankets received at North Depot"; blanks available 140; activity shows "Received stock … available +20 … Maya (Coordinator)"; rev 2.
4. Edit `Oak Shelter / blanket` requested 100 → 90 → actionable 90, notice "Actionable changed 100 → 90"; rev 3.
5. Refresh the tab: persisted state loads (session survives refresh via sessionStorage in the same tab).
6. Sign out → `/`; sign in as Ravi → redirected to `/tasks` placeholder; manually open `/board` → redirected to `/`.
7. Stop API → banner appears within ~7s or on next poll, data stays; restart → recovers on next poll/Retry.
8. Keyboard: Tab/Enter through receive dialog; Escape closes; focus returns to "Receive donation".
9. 360px: no horizontal page scroll; tables scroll inside their container.

Build check:

```bash
pnpm --filter @grace/web typecheck
pnpm --filter @grace/web build   # out/ contains index.html, board/index.html, ...
git add -A && git commit -m "feat(web): app shell, demo sign-in, coordinator board reads, stock and needs"
```

## Pitfalls

- **Static export + `useSearchParams`/dynamic APIs:** avoid them. All pages are client components with no server-only data.
- **Hydration mismatch:** `sessionStorage`/`window` only inside `useEffect`; initial render must match server HTML (render loading state until mounted).
- **`crypto.randomUUID()` in browser:** available on `http://localhost` and HTTPS; guard fallback not needed for dev/deployed (both secure contexts).
- **Trailing slashes:** API paths (`/v1/...`) have no trailing slash; Next routes use trailing slashes in exported files — `router.push('/board')` still works with `trailingSlash: true`.
- **Stale closures in polling:** keep fetcher stable (defined outside render or wrapped with useRef) and key the effect on `[token, ...deps]`.
- **Do not show percentages per SKU combined:** always separate rows.
- **Form defaults:** quantity inputs as strings in state, convert with `Number()` and `Number.isInteger` check on submit; don't send `NaN`.
