# Part 07 — Web: Shell, Demo Sign-in & Coordinator Board (reads, stock, needs, activity)

[← Parts index](../README.md) · Prev: [Part 06](../part-06-api-tasks/SCOPE.md) · Next: [Part 08](../part-08-web-planning/SCOPE.md)

## Goal

A working Next.js app shell with demo persona sign-in and the first half of the coordinator board: summary strip, collection points + receive-donation dialog, shelters & needs + edit dialog, and activity list — all live from the local API with polling and conflict handling. Proposal and tasks sections are added in Part 08; shelter/volunteer pages in Part 09.

## Depends on

Part 04 (reads, auth) and Part 05 (stock/needs writes). Part 06 not required for this part.

## In scope

### App structure

```text
apps/web/
  app/
    layout.tsx              # metadata, globals.css, root html
    globals.css             # Tailwind + a few CSS vars for the palette
    page.tsx                # / : demo sign-in
    board/page.tsx          # /board : coordinator (client component)
    shelter/page.tsx        # placeholder until Part 09 (redirect if not SHELTER)
    tasks/page.tsx          # placeholder until Part 09 (redirect if not VOLUNTEER)
  components/
    AppShell.tsx            # header: title, campaign, revision, asOf, persona, Sign out
    DemoBanner.tsx          # persistent "SYNTHETIC DEMO — no real people, stock or locations"
    PersonaBadge.tsx
    StatusBadge.tsx         # state text + color
    MetricStrip.tsx         # per-SKU summary rows
    StockTable.tsx          # points × sku buckets
    NeedTable.tsx           # shelters × sku needs
    ActivityTable.tsx
    ReceiveStockDialog.tsx
    EditNeedDialog.tsx
    ConflictBanner.tsx
    ErrorBanner.tsx
    LoadingRows.tsx / EmptyState.tsx
    Dialog.tsx              # accessible modal wrapper (native <dialog> or focus-trapped)
  lib/
    api.ts                  # typed fetch client, ApiError, envelope parsing
    session.ts              # sessionStorage token+persona helpers
    polling.ts              # usePolling hook
    format.ts               # permille → percent, timestamps, state labels
    types.ts                # re-export DTO types from @grace/contracts
```

- Add workspace dependencies `@grace/contracts`, `@grace/domain` (for types/helpers if needed).
- `apps/web/.env.example` (from Part 01) and a local `apps/web/.env.local` with `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000`, `NEXT_PUBLIC_DEMO_MODE=true`. Never put secrets here.
- Root script `dev:web` runs `pnpm --filter @grace/web dev`; verify both `pnpm dev:api` and `pnpm dev:web` together.

### API client (`lib/api.ts`)

```ts
export class ApiError extends Error { constructor(public code: ErrorCode, public status: number, message: string, public details?: Record<string, unknown>) }
export async function apiFetch<T>(path: string, opts: {method?: 'GET'|'POST'|'PATCH'; body?: unknown; token?: string | null}): Promise<{data: T; meta?: {asOf: string; revision: number}}>
```

- Base URL: `process.env.NEXT_PUBLIC_API_BASE_URL` (trailing slash stripped); if unset show a visible configuration error (don't silently hit relative path).
- Sets `content-type: application/json` when body present; `authorization: Bearer <token>` when token given.
- Parses JSON even on non-2xx; non-2xx throws `ApiError(code, status, message, details)`. Network failure → `ApiError('NETWORK', 0, 'Cannot reach the server. Check the API is running.')` (local extension; not a server code).
- On `401`: callers clear session and go to `/` (handled in `session.ts` helper `handleUnauthorized`).

### Session (`lib/session.ts`)

- Key `grace.session` in `sessionStorage`: JSON `{token, persona: {personaId, displayName, role, shelterId}}`.
- `getSession()`, `setSession()`, `clearSession()`. Guard `typeof window === 'undefined'` for static export.
- Role home: COORDINATOR → `/board`, SHELTER → `/shelter`, VOLUNTEER → `/tasks`.
- `requireRole(role)` in a client effect: if no session or role mismatch → `router.replace('/')`; while checking render `LoadingRows` (no flash of protected content). Server still enforces everything; this is navigation only.

### Sign-in page (`/`)

- Fetches `GET /v1/session/personas` on mount (no auth). While loading show skeleton; on error show `ErrorBanner` with Retry.
- Lists personas grouped: Coordinator (1), Shelter operators (3, with shelter name), Volunteers (2). One card/button per persona showing displayName and role; clicking calls `POST /v1/session {personaId}`, stores session, navigates to role home.
- If already signed in, show current persona with "Continue" and "Sign out" (or navigate automatically — choose: show a "Continue as …" link; simpler and avoids redirect loops).
- If personas endpoint returns 404 (demo mode off): show "Demo sign-in is disabled for this deployment."
- Visible `DemoBanner`.

### Polling hook (`lib/polling.ts`)

```ts
export function usePoll<T>(fetcher: (token: string) => Promise<T>, deps: unknown[], opts?: {intervalMs?: number}): {
  data: T | null; error: ApiError | null; loading: boolean; stale: boolean; refresh: () => Promise<void>; lastUpdatedAt: string | null;
}
```

- Calls fetcher on mount and when deps change; `refresh()` exposes manual refetch for after mutations/conflicts.
- Interval default 7000ms; only while `document.visibilityState === 'visible'`; also refetch on `visibilitychange` (visible) and window `focus`.
- No overlapping fetches: ignore responses from superseded calls (request counter). Keep previous `data` while refreshing (`loading` only true before first data). On 401 → clear session, redirect `/`.
- Errors do not wipe existing data; expose `error` for a banner.

### Coordinator board (`/board`) — sections in this part

Use `usePoll` on `GET /v1/board` with the coordinator token. Page order and layout follow [UI_UX](../../docs/UI_UX.md) §3 wireframe (proposal & tasks blocks are placeholders "Proposal section loads in Part 08"/"Tasks section loads in Part 08" until Part 08).

1. **AppShell header** — "Grace · Winter Blanket Run · rev N · updated HH:MM:SS" (local time of `asOf`), persona badge, "Sign out" (clears session → `/`), `DemoBanner` below.
2. **MetricStrip** — one row per SKU from `summaryBySku`: `available`, `reserved`, `in transit`, `delivered`, `requested`, `committed`, `unmet` (= `actionable`), and coverage % (from `minCoveragePermille`; `—` if null). Never combine SKUs. Labels spelled out; no color-only meaning.
3. **Collection points** (`StockTable`) — for each point: name + per-SKU buckets `available / reserved / in transit / delivered / lost` (use column headers once; readable at desktop, stacked at narrow widths). Header button **Receive donation** opens `ReceiveStockDialog`.
   - `ReceiveStockDialog`: select point (from board points), select sku (SKUS), quantity (integer 1..10000), optional reason (≤200). Generates `requestId = crypto.randomUUID()` **when the dialog opens**, reuses it across retries of the same submission. Submit disabled while pending with "Saving…". On success: close dialog, `refresh()`, show a small success note (e.g. "+20 blankets at North Depot"). On `409 DUPLICATE_REQUEST`: close dialog and `refresh()`. On `409 VERSION_CONFLICT` or `400`: keep dialog open or close? Rule: show the server message inside the dialog, on stale version also `refresh()` so the next attempt uses fresh server state (request is a delta so retry with a new requestId only after refresh; simpler: close dialog, refresh, show ConflictBanner with message). On network error keep dialog open and show the message; retry reuses `requestId` (safe: if first actually committed, server returns `DUPLICATE_REQUEST` → close+refresh).
4. **Shelters & needs** (`NeedTable`) — rows per shelter × SKU: `requested`, `delivered`, `committed`, `actionable`, `urgent` marker (text "Urgent" badge), `over-committed` badge when `overCommitted`, updated time. Each row has an **Edit** button opening `EditNeedDialog` (coordinator may edit any shelter — assisted entry).
   - `EditNeedDialog`: requested integer 0..10000, urgent checkbox, explains "Changing a need does not move stock or cancel tasks; in-transit bundles stay locked." Sends `PATCH /v1/needs/:needId` with `expectedVersion` from the row. On success: close, `refresh()`, surface `impact` note (previousActionable → newActionable) as a small toast/notice. On `overCommitted` response show the notice: "Requested less than what is already promised. The coordinator must review cancellations; nothing was removed automatically." On `409 VERSION_CONFLICT`: close, refresh, ConflictBanner "This need changed while you were editing. Board refreshed." On error show inside dialog.
5. **Activity** (`ActivityTable`) — newest first from `data.activity` (`movementId, occurredAt HH:MM:SS, type, pointName, shelterName?, sku, quantity, bucketDeltas (formatted as `reserved → available 40` style or compact `avail +40, res −40`), actorName`). Show up to 50 with "Load more" (calls `GET /v1/activity?limit=…` incrementally, or leave server 50 and note that board activity is the latest 50 — MVP: show latest 50, no load-more; the dedicated `/activity` endpoint is used only if easy). Decide: show latest 50 from board; no pagination in UI.

### Shared UI rules

- Palette in `globals.css`: warm neutral background, navy/slate text, amber accents, red reserved for verified conflicts (over-committed, duplicate claim, stale plan), green for delivered/completed. Tailwind utility classes; no decorative animation; respect `prefers-reduced-motion`.
- Every status shown as text; badges never color-only.
- Accessible dialogs: `role="dialog"`, `aria-modal`, labelled title, focus moved to first field on open, Escape closes (when not pending), focus returns to trigger. Buttons real `<button>`, inputs with `<label htmlFor>`.
- Disable mutation buttons while pending; never optimistic-update stock/needs.
- Global `ConflictBanner` area at top of board showing last conflict message with a dismiss; `ErrorBanner` when polling fails ("Connection problem. Retrying…" + Retry).
- Skeletons on first load; no fabricated numbers.

### Explicitly not in this part

- Proposal panel actions, approve, task list, cancel/resolve (Part 08).
- Shelter and volunteer pages beyond placeholders/redirects (Part 09).
- Any state library beyond React hooks; TanStack Query optional but not required.

## Tests / verification

- `pnpm --filter @grace/web build` produces `out/` with `/`, `/board`, `/shelter`, `/tasks`.
- `pnpm --filter @grace/web typecheck` passes.
- Manual (local API + web):
  - `/` lists 6 personas; sign in as coordinator → `/board` shows fixture numbers (available 120/30, requested 300/35, unmet 300/35, 3 shelters, 2 points, and the four synthetic opening stock movements once Part 10 is complete).
  - Receive 20 blankets at North Depot → summary available 140, stock row updated, activity row `RECEIVE_STOCK`, revision 2.
  - Double-click submit / retry after network error doesn't double-receive (requestId reuse + server duplicate check).
  - Edit Oak blanket requested 100→90 → actionable 90, revision 3, notice shows 100→90; over-committed case (after Part 06 data exists) shows the over-committed message.
  - Volunteer/shelter token navigating to `/board` is redirected to `/`.
  - Backend stopped → board still shows last data + Connection problem banner; restart → polling recovers.
  - Keyboard: tab to Receive donation, operate dialog with keyboard, Escape closes.
  - 360px viewport: board readable (tables scroll horizontally or stack).

## Exit checklist

- [ ] `pnpm dev:api` + `pnpm dev:web` together: sign-in → board → receive stock → edit need → activity all work against DynamoDB Local.
- [ ] All mutation requests disable controls while pending; conflicts show a banner and refresh data; no optimistic stock edits.
- [ ] No token/body logged in the browser console; token only in `sessionStorage`.
- [ ] Static export build succeeds and `/board/` exists in `out/`.
- [ ] Synthetic demo notice visible on every route.
- [ ] Committed.
