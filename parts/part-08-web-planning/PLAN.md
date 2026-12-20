# Part 08 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Data plumbing on the board

In `app/board/page.tsx` (from Part 07):

- Add helper maps computed from `data`:
  ```ts
  const pointName = (id: string) => data.points.find(p => p.pointId === id)?.name ?? id;
  const shelterName = (id: string) => data.shelters.find(s => s.shelterId === id)?.name ?? id;
  ```
- Add `actionPending: string | null` state; pass `setActionPending` or individual `onBusy` props to panels.
- Keep `banner` as `{tone: 'ok'|'conflict'|'error', message: string, action?: {label: string; run: () => void}} | null`.
- Remove placeholder proposal/tasks sections; render `<ProposalPanel .../>` at section 4 and `<TaskTable .../>` at section 5.

## Step 2 — `components/ProposalPanel.tsx`

Props:

```ts
{
  draft: PlanView | null; approved: PlanView | null;
  campaign: BoardResponse['data']['campaign'];
  pointName: (id: string) => string; shelterName: (id: string) => string;
  token: string;
  busy: string | null;
  onBusy: (op: string | null) => void;
  refresh: () => Promise<void>;
  notify: (banner: Banner) => void;
}
```

Behavior:

- **Generate / Regenerate** button:
  ```ts
  async function generate() {
    onBusy('generate');
    try { await generatePlan(token, {}); await refresh(); notify({tone:'ok', message:`Draft generated from revision ${campaign.revision}.`}); }
    catch (e) { notifyFromError(e, 'generate'); }
    finally { onBusy(null); }
  }
  ```
  - Label: `draft ? 'Regenerate' : 'Generate proposal'`; pending label "Generating…"; disabled while `busy`.
- Draft display:
  - `isStale = draft.effectiveStatus === 'STALE' || draft.inputRevision !== campaign.revision`.
  - Badge: `DRAFT` (info) or `STALE — regenerate` (warn/danger).
  - Header: `Input revision ${draft.inputRevision} · current revision ${campaign.revision} · ${formatTime(draft.createdAt)}`.
  - Stale banner text as in SCOPE.
  - Bundles table/list: each `bundle` → `#${index}`, `${pointName(pointId)} → ${shelterName(shelterId)}`, `${quantity} ${sku}`.
  - Metrics grid per `metricsBySku` row: SKU label; `proposed`, `remainingUnmet`, `Proposed coverage {formatPermille(proposedMinCoveragePermille)}`, `bundles`, `estimatedKm` (label "Estimated one-way km (proxy)").
  - Explanations list: `draft.perShelter.map(row => ...)` → shelter name (map by id from board) + sku + sentence + reason codes (`row.reasonCodes.join(', ')`) + numbers line `requested ${row.requested} · delivered ${row.delivered} · committed ${row.committed} · actionable ${row.actionable} · proposed ${row.proposed} · unmet ${row.remainingUnmet}`.
  - Warnings: render `draft.warnings` as list; prefix map: `URGENT_UNMET` → "Urgent need still unmet", `NO_STOCK` → "No stock", `NO_ROUTE` → "No route", default show raw code.
  - Approve button: **disabled** when `isStale || draft.bundles.length === 0 || busy !== null`; title text explains why ("Stale — regenerate first", "No bundles to approve"). Opens `ApprovePlanDialog` (local state `approveOpen`).
- `ApprovePlanDialog` (inline component or separate file):
  - Props: `draft, campaign, open, onClose, onApproved, onConflict, token, pointName, shelterName`.
  - Lists bundles + revision + explanatory sentence.
  - Confirm handler calls `approvePlan(token, draft.planId, {expectedRevision: campaign.revision})`:
    - success: `onClose(); await refresh(); notify ok "Plan approved — N tasks created"`.
    - `ApiError` status 409 codes `STALE_PLAN` / `INVALID_TRANSITION` / `INSUFFICIENT_STOCK`: `onClose(); await refresh();`
      - `STALE_PLAN`: message uses `details.currentRevision` if present; banner `{tone:'conflict', message, action:{label:'Regenerate', run: generate}}`.
      - others: banner `{tone:'conflict', message: err.message}`.
    - `EMPTY_PLAN` (422): close + refresh + conflict banner.
    - else: inline error text in dialog, keep open.
  - Pending state "Approving…"; disable close/escape while pending.
- Approved summary when `draft` is null and `approved` exists (or always below): `Last approved plan: {approved.bundles.length} bundles · {formatTime(approved.approvedAt)}` with link-less expandable list optional (skip).
- Empty draft (0 bundles): show "No bundles to approve — all actionable needs are covered or no stock is available." and disabled Approve.

## Step 3 — `components/TaskTable.tsx`

Props: `{ tasks: TaskView[]; token; busy; onBusy; refresh; notify }`.

- Render as table on `md+`, cards on mobile (or scrollable table; keep action buttons big enough on touch).
- Row fields: `taskId` short (show `index` + route + qty instead of full id; put full id in `title`), `pointName → shelterName`, `sku`, `quantity`, state badge, `claimedByName ?? '—'`, `received ${receivedQty} / unresolved ${unresolvedQty}` shown when `receivedQty > 0 || unresolvedQty > 0`, `formatTime(updatedAt)`, actions.
- Actions:
  - `canCancel = state === 'OPEN' || state === 'CLAIMED'` → **Cancel** button → opens `CancelTaskDialog`.
  - `canResolve = state === 'PARTIALLY_RECEIVED' && unresolvedQty > 0 && remainingExpected === false` → **Resolve** button → opens `ResolveTaskDialog`.
  - (Optional read-only note for tasks waiting on someone else: skip.)
- Keep one dialog open at a time: local state `cancelTask: TaskView | null`, `resolveTask: TaskView | null`.

### `CancelTaskDialog`

- Body: route summary, qty/sku, shelter name, effects sentence from SCOPE; `<textarea>` reason (required, maxLength 200, default "Need reduced — not yet picked up"); `aria-describedby`.
- Confirm: `cancelTask(token, task.taskId, {expectedVersion: task.version, reason: reason.trim()})`.
  - Success: close; `await refresh()`; notify ok `Bundle cancelled — ${qty} ${sku} returned to available at ${pointName}.`
  - `INVALID_TRANSITION` / `VERSION_CONFLICT` / `TASK_ALREADY_CLAIMED`: close; `await refresh()`; conflict banner with `err.message`.
  - other: inline error, stay open; pending disables.
- If `reason.trim().length === 0` → disable confirm or show inline "Reason is required".

### `ResolveTaskDialog`

- Body: `unresolvedQty` + sku + shelter; radio group (fieldset/legend "What happened to these units?"), values `RETURNED | LOST | DELIVERED` with explanations from SCOPE; default none selected (confirm disabled until chosen).
- Confirm: `resolveTask(token, task.taskId, {outcome, expectedVersion: task.version})`.
  - Success: close; refresh; notify ok `Resolved ${qty} units as ${outcome.toLowerCase()}.`
  - `INVALID_TRANSITION` / `VERSION_CONFLICT`: close; refresh; conflict banner.
  - other: inline error.

## Step 4 — Error helper

Create `lib/errors.ts`:

```ts
export function isApiError(e: unknown): e is ApiError
export function messageOf(e: unknown): string
```

Use `messageOf` for inline errors and `ApiError.code`/`status`/`details` for branches. Never render `details` unformatted beyond specific known keys (`currentRevision`, `state`, `claimedByName`).

## Step 5 — Manual verification

Run through SCOPE's acceptance list with the local stack (`pnpm seed:local`, `pnpm reset:local` between runs as needed). For step 5 (stale race), use two browser tabs or curl + tab:

```bash
# with a draft already generated in the browser at rev 1
COORD=$(curl -s -X POST localhost:4000/v1/session -H 'content-type: application/json' -d '{"personaId":"coordinator"}' | jq -r .data.token)
curl -s -X POST localhost:4000/v1/stock/receive -H "authorization: Bearer $COORD" -H 'content-type: application/json' \
  -d '{"pointId":"point-south","sku":"blanket","quantity":10,"requestId":"33333333-3333-4333-8333-333333333333"}'
# within 7s the /board draft badge flips to STALE; or click Approve before the poll → 409 banner
```

For step 7 (resolve), create a partial receipt quickly:

```bash
# after approving and claiming/picking up one task as a volunteer (see Part 06 curl smoke)
curl -s -X POST localhost:4000/v1/tasks/$TASK/receive -H "authorization: Bearer $OAK" -H 'content-type: application/json' \
  -d '{"receivedQuantity":35,"remainingExpected":false,"expectedVersion":3,"requestId":"44444444-4444-4444-8444-444444444444"}'
```

Then Resolve in the board UI.

Build & commit:

```bash
pnpm --filter @grace/web typecheck
pnpm --filter @grace/web build
git add -A && git commit -m "feat(web): proposal panel, atomic approval flow, task cancel and resolve"
```

## Pitfalls

- **Single source of truth:** read the draft from `board.plans.latestDraft` after `refresh()`; don't store the POST `/plans` response separately unless you immediately refresh (do refresh, then rely on polled state).
- **Don't let a stale poll overwrite a newer mutation result:** always `await refresh()` after success; the poll fetcher returns the same server state, so no conflict.
- **Retry after `STALE_PLAN`:** never retry approve automatically; the user must regenerate.
- **`busy` locking:** disable all conflicting top-level buttons while any mutation is pending to avoid double submits (e.g., double Generate creating two drafts).
- **Reason field:** server requires 1..200 chars; block empty submits client-side.
- **`remainingExpected` on PICKED_UP tasks:** it is `null`; do not treat null as false for Resolve — require `state === 'PARTIALLY_RECEIVED' && remainingExpected === false && unresolvedQty > 0`.
- **Numbers formatting:** use plain integers for counts; `estimatedKm` as integer km; no thousands separators needed but `toLocaleString()` is fine.
- **Warnings:** render as human-readable text; raw codes in parentheses acceptable if unknown.
