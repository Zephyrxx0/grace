# Part 08 — Web: Proposal Panel, Approval & Task Actions (Coordinator)

[← Parts index](../README.md) · Prev: [Part 07](../part-07-web-core/SCOPE.md) · Next: [Part 09](../part-09-web-mobile/SCOPE.md)

## Goal

Complete the coordinator board: generate a draft proposal, read its explanation/metrics, approve it atomically with stale handling, and act on tasks (cancel pre-pickup, resolve unresolved custody) — so the whole coordinator side of the demo runs from `/board`.

## Depends on

Part 07 (board, polling, dialogs, banners) and Part 06 (task endpoints).

## In scope

### Proposal section (`components/ProposalPanel.tsx` + `ApprovePlanDialog.tsx`)

Data comes from `board.plans.latestDraft` / `board.plans.latestApproved` (server-derived; never keep a separate client copy of the plan as the source of truth).

- **No draft, no approved**: text "Generate a proposal from current stock and needs." + button **Generate proposal**.
- **Generate proposal** button (always visible in section header while coordinator is on the page; disabled while pending):
  - Calls `POST /v1/plans` with body `{}` (all SKUs; no sku filter UI in MVP).
  - On success → `await refresh()` (the new plan comes back as `latestDraft`), notice "Draft generated from revision N".
  - On `422 PLAN_TOO_LARGE`: conflict banner with message.
  - Disable button while pending with "Generating…".
- **Draft card** (when `latestDraft` exists):
  - Header line: `inputRevision N · status badge` where badge text is `DRAFT` or `STALE — regenerate` (from `effectiveStatus`). Also show `createdAt` time.
  - **Stale** (`effectiveStatus === 'STALE'` or `inputRevision !== campaign.revision`): amber/red banner inside panel: "Planning inputs changed (revision {inputRevision} → {campaign.revision}). Generate a new proposal before approving." Approve disabled. Generate/Regenerate still enabled.
  - **Bundles/transfers list**: for each bundle: `#{index} {pointName} → {shelterName} · {quantity} {sku}`; group or list transfers summary (`{pointName} → {shelterName}: {qty} {sku}`). Use names by mapping from `board.points`/`board.shelters`.
  - **Metrics per SKU** (from `plan.metricsBySku`): proposed, remainingUnmet, `proposedMinCoveragePermille` (label "proposed coverage" — never presented as delivered), bundles, estimatedKm. Per SKU, never combined.
  - **Per-shelter explanations** (`plan.perShelter`): row per shelter × sku: `{shelterName} · {sku}` — sentence `explanation` plus reason codes as small text/`title`. Include `requested/delivered/committed/actionable/proposed/remainingUnmet` numbers in a compact line.
  - **Warnings** (`plan.warnings`): bullet list when non-empty, with humanized labels for the known prefixes (`URGENT_UNMET`, `NO_STOCK`, `NO_ROUTE`, `LIMITED_STOCK` — map or show code + ids).
  - **Approve plan** button: enabled only when `effectiveStatus === 'DRAFT'` and `bundles.length > 0`; disabled with hint "No bundles to approve" when empty; opens `ApprovePlanDialog`.
- **Approved summary** (`latestApproved`): compact line when no draft or below the draft card: "Last approved plan: {bundles.length} bundles · approved {time}". Not required to show full details; keep it small.
- **ApprovePlanDialog**:
  - Lists bundles to create (`point → shelter · qty sku`), the revision `expectedRevision = campaign.revision`, and a short explanation ("Approving reserves stock and creates N pickup tasks. This is atomic: if anything changed, nothing is written.").
  - Confirm button "Approve & create tasks" disabled while pending ("Approving…").
  - Calls `POST /v1/plans/{latestDraft.planId}/approve` with `{expectedRevision: campaign.revision}`.
  - Success: close dialog; `await refresh()`; success notice `Plan approved — {tasksCreated} tasks created` (task IDs optional in notice; tasks table below shows them).
  - `409 STALE_PLAN` / `409 INVALID_TRANSITION` / `409 INSUFFICIENT_STOCK`: close dialog; `await refresh()`; conflict banner: server message (for STALE_PLAN: "Planning inputs changed (now revision {details.currentRevision}). The old proposal was not committed. Generate a new proposal.") with a **Regenerate** action button that calls generate.
  - `422 EMPTY_PLAN`: close; refresh; banner "Plan has no bundles to approve."
  - Other errors: inline in dialog.
- **Regenerate**: the Generate button becomes "Regenerate" when a draft exists; calls the same endpoint and replaces the visible draft after refresh (old drafts become stale/irrelevant server-side).

### Tasks section (`components/TaskTable.tsx` + `CancelTaskDialog.tsx` + `ResolveTaskDialog.tsx`)

From `board.tasks` (all tasks, newest updated first).

- Columns: Task/Bundle, Route (`pointName → shelterName`), SKU, Qty, State (`StatusBadge` with text), Claimant (`claimedByName` or "—"), Received/Unresolved (`receivedQty` / `unresolvedQty` when > 0 or state partial), Updated time, Actions.
- Actions:
  - **Cancel** button only when `state ∈ {OPEN, CLAIMED}`. Opens `CancelTaskDialog`: shows bundle summary + stock/need effects ("Returns {qty} {sku} to available stock at {pointName} and reduces {shelterName}'s committed need by {qty}."); required reason text (1..200 chars, default suggestion "Need reduced — not yet picked up"); confirm "Cancel bundle" disabled while pending; calls `POST /v1/tasks/{taskId}/cancel {expectedVersion: task.version, reason}`. Success: close + refresh + notice. `409 INVALID_TRANSITION` (e.g. someone picked up meanwhile): close + refresh + conflict banner (message from server). `409 VERSION_CONFLICT`: close + refresh + conflict banner. Other errors inline.
  - **Resolve** button only when `state === 'PARTIALLY_RECEIVED' && unresolvedQty > 0 && remainingExpected === false`. Opens `ResolveTaskDialog`: shows `unresolvedQty` units of `sku` in unresolved custody and radio options with plain explanations:
    - `RETURNED` — "Returned to stock: in transit → available."
    - `LOST` — "Lost: in transit → lost."
    - `DELIVERED` — "Actually delivered: in transit → delivered and recorded as received by the shelter."
    Confirm "Resolve {qty} units" disabled while pending; calls `POST /v1/tasks/{taskId}/resolve {outcome, expectedVersion: task.version}`. Success: close + refresh + notice. Conflicts: same pattern.
  - No other actions. No quantity editing on tasks. Disabled state shown with text reason.
- Note when there are no tasks: "No bundles yet. Approve a proposal to create pickup tasks."

### Board wiring changes

- Remove the Part 07 placeholder sections for Proposal and Tasks.
- Add `busy` flags per operation (generate / approve / cancel / resolve / receive / edit need) so overlapping dialogs/buttons are disabled; simplest: one `actionPending: string | null` state in the page and pass down.
- Conflict banner gains optional `action: {label, onClick}` for Regenerate.
- After every successful mutation, `await refresh()` before closing notices.

### Out of scope

- Shelter and volunteer pages (Part 09).
- Any manual JSON editing or dev-only debug panel.
- Activity pagination beyond latest 50.

## Server contract reminders (from Part 05/06)

- `POST /v1/plans` → `201 {data: PlanView, meta}`; `PlanView` includes `bundles`, `transfers`, `perShelter`, `metricsBySku`, `warnings`, `effectiveStatus`.
- `POST /v1/plans/:id/approve` → `200 {data:{plan, taskIds, tasks, revision, summary:{tasksCreated, stockUpdates, needUpdates}}, meta}`.
- `POST /v1/tasks/:id/cancel` → `200 {data:{task, stock, need, revision}, meta}`.
- `POST /v1/tasks/:id/resolve` → `200 {data:{task, stock, need, revision}, meta}`.
- Errors: `STALE_PLAN` details `{currentRevision}`; `TASK_ALREADY_CLAIMED` details `{state, claimedByName?}`; others as `ApiError`.

## Manual acceptance (local, after Part 06 backend is live)

1. Seed fresh local data, sign in as Maya on `/board`.
2. **Generate proposal** → draft shows 6 bundles (blankets 40/40/40 north→Oak, south→Maple, north→Pine; jackets north→Oak 15, south→Maple 12, north→Maple 3), metrics per SKU, per-shelter explanations, revision 1, DRAFT badge, Approve enabled.
3. **Approve** → dialog lists 6 bundles; confirm → notice "Plan approved — 6 tasks created"; board: stock available 0 everywhere, reserved 80/40 blankets + 18/12 jackets, needs committed 40/40/40 + 15/15, tasks table shows 6 OPEN tasks, activity has 6 `PLAN_APPROVED` rows; revision 2.
4. **Stale path:** edit a need (or receive stock) in another tab / via dialog after generating a second draft → draft card shows STALE badge and disabled Approve; clicking Approve is impossible; Regenerate creates a new DRAFT at the new revision.
5. **Stale race path (simulated):** generate draft in tab A; in tab B (curl or second browser) receive stock; wait for tab A poll (~7s) → draft becomes STALE; if Approve was clicked before poll, server `409 STALE_PLAN` → dialog closes, board refreshes, conflict banner appears with Regenerate.
6. **Cancel** an OPEN task → confirm dialog requires a reason; after success the task is CANCELLED and stock/need updated; Cancel button gone. (To see a CLAIMED task, claim it in Part 09 or curl.)
7. **Resolve**: use curl or the Part 09 shelter page to create a partial receipt with remainder not expected → board task shows `PARTIALLY_RECEIVED`, received 35 / unresolved 5 → Resolve dialog offers RETURNED/LOST/DELIVERED; resolve RETURNED → task unresolved 0, stock available +5, activity row `RESOLVE_RETURNED`.
8. Every conflict path leaves the page usable: no dead ends, no stale disabled buttons after refresh.
9. Empty plan: after all stock is reserved, Generate → draft with 0 bundles → "No bundles to approve", Approve disabled.
10. Keyboard + 360px: dialogs usable; task cards/table readable.

## Exit checklist

- [ ] Generate → approve → cancel → resolve all work from `/board` against the local API.
- [ ] Stale draft is visibly marked and cannot be approved; `409 STALE_PLAN` from a race is recoverable via the banner's Regenerate.
- [ ] No button ever sends a request while disabled/pending; no optimistic stock/need/task changes (everything comes from the refresh).
- [ ] Server error `code` + `message` shown to the user; no raw stack traces or JSON dumps.
- [ ] `pnpm --filter @grace/web typecheck` and `build` pass; static `out/` rebuilt.
- [ ] Committed.
