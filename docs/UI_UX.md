# Grace — UI / UX (MVP)

[← README](README.md) · v2.0 MVP

## 1. Direction

Calm operational tool, not a charity landing page. Warm neutral background, navy/slate text, amber emphasis, red only for verified conflicts (over-committed, duplicate claim, stale plan), green for completed delivery. Status is always written out, never color-only. Dense tables on desktop, large touch targets and stacked cards at 360px for shelter/volunteer flows. Persistent `SYNTHETIC DEMO` badge. No decorative animation.

Stack: Next.js App Router, TypeScript, Tailwind. A small set of local components is enough; shadcn/ui optional. TanStack Query optional; a simple typed fetch + polling hook is acceptable.

## 2. Routes

| Route | Role | Purpose |
|---|---|---|
| `/` | public (demo) | Persona sign-in, one-line explanation, synthetic badge |
| `/board` | coordinator | Stock, needs, proposal/approval, tasks, activity |
| `/shelter` | shelter operator | Own needs, incoming tasks, receipt, own explanation |
| `/tasks` | volunteer | Open bundles, claim, pickup, own tasks |

No other pages in the MVP. No admin, reports, simulation, map, public needs, settings, or network pages.

## 3. Coordinator board (`/board`)

Single scrolling page with anchored sections; sticky top bar shows campaign, revision, `asOf`, persona, sign out.

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Grace · Winter Blanket Run · rev 5 · updated 10:04   [Maya ▾] [out]  │
│ SYNTHETIC DEMO — no real people, stock or locations                  │
├──────────────────────────────────────────────────────────────────────┤
│ BLANKETS  available 40 · reserved 40 · in transit 40 · delivered 0  │
│           requested 330 · committed 80 · unmet 250                   │
│ JACKETS   available 0 · reserved 30 · in transit 0  · delivered 0    │
│           requested 35 · committed 30 · unmet 5                      │
├──────────────────────────────────────────────────────────────────────┤
│ COLLECTION POINTS                              [Receive donation]    │
│ North Depot  blankets 0/40/40/0/0 · jackets 0/18/0/0/0               │
│ South Depot  blankets 40/0/0/0/0  · jackets 0/12/0/0/0               │
│ (available / reserved / in transit / delivered / lost)               │
├──────────────────────────────────────────────────────────────────────┤
│ SHELTERS & NEEDS                                                     │
│ Shelter      SKU       Requested  Delivered  Committed  Actionable   │
│ Oak          blanket   100        0          40         60           │
│ Oak          jacket    20         0          15         5            │
│ Maple        blanket   100        0          0          100          │
│ Pine         blanket   130 ⚑      0          40         90  (urgent) │
│ (edit requested / urgent)                                            │
├──────────────────────────────────────────────────────────────────────┤
│ PROPOSAL  (input rev 5 · DRAFT)                [Generate proposal]   │
│ Urgent Pine first: 40 south→Pine (blankets)                          │
│ Oak: 0 proposed; 60 unmet. Maple: 0 proposed; 100 unmet.             │
│ Pine: 40 proposed; 50 unmet. Locked: 40 in transit (Oak).            │
│ Metrics: proposed 40 · remaining unmet 210 · bundles 1 · est. 6 km   │
│ Explanation: …                                                       │
│ [Approve plan]  [Regenerate]                                         │
├──────────────────────────────────────────────────────────────────────┤
│ TASKS                                                                │
│ Bundle 1  north→Oak  40 blankets  PICKED_UP   Ravi   —               │
│ Bundle 2  south→Maple 40 blankets CANCELLED   —      —               │
│ Bundle 3  south→Pine 40 blankets  OPEN        —      [Cancel]        │
│ (claimed tasks show claimant; pre-pickup coordinator may cancel)     │
├──────────────────────────────────────────────────────────────────────┤
│ ACTIVITY (latest 50)                                                 │
│ 10:04 CANCEL  south reserved→available 40  by Maya                   │
│ 10:02 PICKUP  north reserved→in transit 40 by Ravi                   │
└──────────────────────────────────────────────────────────────────────┘
```

### Sections and behavior

1. **Summary strip** — per SKU: available, reserved, in transit, delivered, requested, committed, actionable. "unmet" on the live board = sum of shelters' `actionable`; in the proposal it is `remainingUnmet` (after hypothetical allocation). Values are live from the last fetch; show `revision` and `asOf`. No combined blanket+jacket percentage.
2. **Collection points** — table per point × SKU: available / reserved / in transit / delivered / lost, version. `Receive donation` opens a dialog: point, SKU, positive integer quantity, optional reason. Generate a UUID `requestId` when the dialog opens and reuse it for retries; disable submit while pending. On `409 DUPLICATE_REQUEST`, close and refresh.
3. **Shelters & needs** — one row per shelter × SKU: requested, delivered, committed, actionable, urgent flag, over-committed badge, updated time. Coordinator may edit requested/urgent for any shelter (assisted entry); dialog requires `expectedVersion` from the row and explains that in-transit stock is not changed. After save, refresh board; any proposal becomes stale.
4. **Proposal** —
   - `Generate proposal` calls `POST /plans` with current revision, then shows the returned DRAFT. Disable while pending.
   - DRAFT shows input revision vs current revision. If they differ, badge `STALE — regenerate` and disable Approve.
   - Show transfers and bundle splits; metrics per SKU; per-shelter explanation; warnings (`limited stock`, `locked in transit`, `over-committed`, `no route`).
   - Approve requires a confirmation dialog listing bundles/tasks to create, revision, and the explanation. On success show created task IDs and refreshed balances; on `409` keep the dialog closed, refresh board, and show a non-destructive stale/conflict banner with a `Regenerate` action.
   - `Regenerate` replaces the visible draft; no stock changes until approval.
5. **Tasks** — grouped by active/recent. Show state, source point, shelter, SKU, quantity, claimant, received/unresolved. Actions:
   - `Cancel` only for OPEN/CLAIMED; confirm reason; refresh.
   - `Resolve` only for PARTIALLY_RECEIVED with unresolved > 0; choose RETURNED / LOST / DELIVERED; confirm; refresh.
   - No "force deliver", no quantity editing on tasks.
6. **Activity** — plain table from `GET /activity`; newest first; `Load more` if needed. No export button in MVP.

### Conflict/empty/loading states

- First load: skeleton rows, no fake counts.
- No stock: show zero values and `No available stock` explanation in the proposal panel; Generate still allowed to show shortage.
- No draft: proposal panel explains "Generate a proposal from current stock and needs."
- Empty plan (no transfers): show valid zero proposal and `No bundles to approve`; Approve disabled.
- Stale approval: banner "Planning inputs changed (revision 3 → 4). The old proposal was not committed. Generate a new proposal." Refresh automatically.
- Approval conflict/insufficient stock: same safe refresh; never show partial success.
- API offline: banner with retry; do not invent local stock changes.

## 4. Shelter view (`/shelter`)

Mobile-first, single column; own data only.

```text
SYNTHETIC DEMO · Oak Shelter · rev 6
[Need: blankets]  Requested [100]  Urgent [ ]  [Save]
  delivered 35 · committed 0 · actionable 65 · no over-commit
[Need: jackets]   Requested [20]   Urgent [ ]  [Save]
  delivered 15 · committed 0 · actionable 5

INCOMING / RECENT
Bundle north→Oak 40 blankets · PARTIALLY_RECEIVED · Ravi · picked up 10:02
  received 35 of 40 · remaining not expected · 5 unresolved custody
  [Contact coordinator]  (coordinator resolves returned/lost/delivered)

WHY THIS AMOUNT
"You requested 100 blankets. 40 were approved for delivery; 35 have arrived;
5 remain unresolved. 65 remain unmet: the original 60-unit gap plus the 5
units reopened because the remainder was not received."  Policy: urgent first, then fair share.
```

While a task is still `PICKED_UP` or `PARTIALLY_RECEIVED` with `remainingExpected = true`, the card shows the receipt form instead:

```text
Bundle north→Oak 40 blankets · PICKED_UP · Ravi · picked up 10:02
  Received [35] of 40 · remaining expected? [Yes ▾] · [Confirm receipt]
  → 35 delivered, 5 still expected and still committed.
```

- Need edit: integer requested ≥ 0, urgent toggle, Save with `expectedVersion`. Show impact immediately after response. If `overCommitted`, show "You asked for less than what is already promised. The coordinator must review cancellations; nothing was removed automatically."
- Incoming tasks: quantity, source point name, state, claimant display name, timestamps. No other shelter data, no stock table.
- Receipt: only for own shelter's PICKED_UP or PARTIALLY_RECEIVED (remaining expected) tasks. Received quantity input defaults to outstanding; allow 0..outstanding. `remainingExpected` is a required choice (Yes/No). Explain in plain words:
  - Yes: "The rest is still on its way; it stays committed."
  - No: "The rest is not expected; it becomes unresolved custody and your unmet need reopens. Nothing is marked delivered unless received."
  - Confirm uses a UUID `requestId` generated per form open; disable while pending. On 409 duplicate, refresh.
- Explanation: latest relevant plan's per-shelter rows + live counters. If plan is stale relative to revision, label "A newer need update exists; this explanation reflects the last approved plan."
- No approve/cancel/generate buttons.
- Contact action is plain text (`Contact your coordinator`) — no messaging feature.

## 5. Volunteer view (`/tasks`)

Mobile-first; two sections.

```text
SYNTHETIC DEMO · Ravi · rev 2

AVAILABLE BUNDLES
[ south → Maple Shelter · 40 blankets · 3 km ]  [Claim]
[ north → Pine Shelter · 40 blankets · 9 km ]   [Claim]
(jacket bundles listed the same way; omitted here for brevity)

MY TASKS
north → Oak Shelter · 40 blankets · CLAIMED · claimed 10:01
  [Confirm pickup]
```

- `Claim` sends `expectedVersion` from the card. On success move to My Tasks; on `409 TASK_ALREADY_CLAIMED`, show "Another volunteer just claimed this bundle", refresh list, and remove the card. Never silently reassign.
- `Confirm pickup` only on own CLAIMED tasks; after success show PICKED_UP and "Waiting for shelter to confirm receipt."
- No stock quantities editing, no delivery confirmation, no other volunteer names except "claimed" state (the server may include a display name; keep it minimal).
- Show bundle SKU/qty, source point, destination shelter, state, and time. No exact addresses in MVP; names only.
- Poll every ~7s while visible so a claimed bundle disappears; also refetch on focus.

## 6. Shared components and state

Suggested small component set: `AppShell`, `DemoBanner`, `PersonaBadge`, `MetricStrip`, `StockTable`, `NeedTable`, `ProposalPanel`, `ExplanationBlock`, `TaskCard`, `TaskTable`, `ReceiveDialog`, `ResolveDialog`, `StatusBadge`, `ConflictBanner`, `EmptyState`, `LoadingRows`.

- TanStack Query keys include `revision`/persona and endpoint; mutations invalidate board/shelter/tasks after success or conflict.
- Disable submit while a mutation is pending; never optimistic-update stock/needs.
- Show server error `code` + message; map `409` to a refresh action, not a retry with altered data.
- Session token in `sessionStorage`; clear on sign-out. Do not log tokens.
- Polling pauses when the tab is hidden; resume on focus.

## 7. Accessibility and responsive behavior

- Semantic headings, labelled form controls, visible focus, keyboard-operable dialogs and buttons.
- Touch targets ~44px; single-column shelter/volunteer layouts at 360px; tables become stacked cards on narrow screens.
- Status text accompanies color; red/green never sole cue.
- Reduced-motion preference respected (no animations anyway).
- Plain-language labels; "revision" explained as "planning version"; "committed" as "promised but not yet received"; "in transit" as "picked up, not yet received".
- Synthetic demo notice on every route; no real PII.

## 8. UX acceptance

- Coordinator can complete stock receipt → need edit → generate → approve → view tasks → cancel a pre-pickup bundle → resolve unresolved custody without leaving `/board`.
- Shelter can update own need and record a partial receipt at 360px; cannot see another shelter's data or stock board.
- Two volunteers on two devices: exactly one claims a bundle; loser sees a clear message and refreshed list.
- Stale approval and duplicate claim are recoverable in one or two actions; no dead ends or hidden retry loops.
- No screen shows proposed quantities as delivered, or combined unlike SKUs in one percentage.
