# Part 09 — Web: Shelter & Volunteer Mobile Flows

[← Parts index](../README.md) · Prev: [Part 08](../part-08-web-planning/SCOPE.md) · Next: [Part 10](../part-10-lived-in/SCOPE.md)

## Goal

The two mobile-first actor screens: `/shelter` (own needs, incoming bundles, receipt confirmation including partial + unresolved, own explanation) and `/tasks` (open bundles, claim, pickup, my tasks) — with polling, conflict recovery, and a usable 360px layout. After this part the complete product is usable in a browser locally.

## Depends on

Part 07 (app shell, session, api client, polling, dialogs), Part 06 (task endpoints, shelter/volunteer reads).

## In scope

### `/shelter` — shelter operator

- Guard: requires session role `SHELTER`; else redirect `/`.
- Poll `GET /v1/shelter` every 7s + on focus (reuse `usePoll`). `data`: `{shelter:{shelterId,name}, needs: NeedView[], tasks: TaskView[], explanation: {planId, effectiveStatus, inputRevision, stale, rows} | null, revision}`.
- Layout (single column; mobile-first; matches [UI_UX](../../docs/UI_UX.md) §4 wireframe):
  1. Header (from `AppShell` or a compact variant): `SYNTHETIC DEMO`, shelter name, `rev N`, `updated HH:MM`, persona, Sign out.
  2. **Needs** cards, one per own need: SKU label; `Requested` number input + `Urgent` checkbox + **Save** button (`EditNeedForm` inline per card, not a dialog — matches mobile spec); status line `delivered D · committed C · actionable A` + `over-committed` badge when `overCommitted`. Save sends `PATCH /v1/needs/{needId}` with `{requested, urgent, expectedVersion}`. Disable inputs while saving. On success: refresh, show notice with impact (`Actionable X → Y`, and if overCommitted the warning text). On `VERSION_CONFLICT`: refresh, banner "Your need changed elsewhere. Refreshed — review before saving." On other errors inline.
     - Over-committed copy: "You asked for less than what is already promised. The coordinator must review cancellations; nothing was removed automatically."
  3. **Incoming / recent tasks** list (own shelter only): each task shows route source point name → shelter, qty + SKU, state badge, claimant name (`claimedByName ?? '—'`), timestamps (`pickedUpAt`, `receivedAt`, `cancelledAt`). Sorted as returned by server (updatedAt desc).
     - For tasks where `state === 'PICKED_UP'` or (`state === 'PARTIALLY_RECEIVED'` && `remainingExpected !== false`): show **receipt form** (`ReceiveForm`):
       - `Received [input] of {quantity}` — default value = `quantity - receivedQty` (the outstanding amount); integer input `0..outstanding`.
       - `Remaining expected?` required select/radio: **Yes** / **No** with plain help text from UI_UX §4:
         - Yes: "The rest is still on its way; it stays committed."
         - No: "The rest is not expected; it becomes unresolved custody and your unmet need reopens. Nothing is marked delivered unless received."
       - Confirm button **Confirm receipt**; on open (when form first rendered for that task state version) generate `requestId = crypto.randomUUID()` and keep it until the task changes (key by `taskId + task.version` so e.g. after a partial-with-expected the next form gets a new requestId). Disable while pending ("Saving…").
       - Calls `POST /v1/tasks/{taskId}/receive {receivedQuantity, remainingExpected, expectedVersion: task.version, requestId}`.
       - Success: refresh; notice e.g. "Recorded 35 received. 5 remain unresolved custody." or "Receipt confirmed — 35 delivered." Derive from returned `task`/`need`: if `task.unresolvedQty > 0` and `task.remainingExpected === false` → "{rq} delivered, {uq} unresolved custody. The coordinator must resolve them; your unmet need reopens for {uq}." If `remainingExpected === true` → "{rq} delivered, {uq} still expected."
       - `409 DUPLICATE_REQUEST`: refresh, close/clear the form (task likely updated), banner "That receipt was already recorded. Refreshed." 
       - `409 VERSION_CONFLICT`/`INVALID_TRANSITION`: refresh, banner with server message.
       - `400`: inline error.
     - For `PARTIALLY_RECEIVED` with `remainingExpected === false` and `unresolvedQty > 0`: no receipt form; show line "received {receivedQty} of {quantity} · {unresolvedQty} unresolved custody — contact your coordinator." (No button; resolution is coordinator-only. Do not claim messaging exists.)
     - For `OPEN`/`CLAIMED`: show "Waiting for a volunteer" / "Claimed by {name} — not yet picked up".
     - For `DELIVERED` / `CANCELLED`: read-only.
  4. **Why this amount** (`ExplanationBlock`): if `explanation === null` → "No plan has been proposed yet." Else:
     - If `explanation.stale`: label "A newer update exists; this explanation reflects the last plan at revision {inputRevision}." Otherwise label `Plan {effectiveStatus}` + revision.
     - For each row in `explanation.rows`: `{sku}` — sentence `row.explanation`; and a live-numbers line from the current need: requested/delivered/committed/actionable/proposed/remainingUnmet. Policy footnote: "Policy: urgent needs first, then fair share; nearest collection point supplies."
- No approve/cancel/generate buttons. No global stock table. No other shelters' data exists in the response at all.

### `/tasks` — volunteer

- Guard: requires session role `VOLUNTEER`; else redirect `/`.
- Poll `GET /v1/volunteer/tasks` every 7s + on focus. `data`: `{open: VolunteerTaskView[], mine: VolunteerTaskView[]}` where `VolunteerTaskView` = task fields + `distanceKm`.
- Layout (single column mobile-first; matches [UI_UX](../../docs/UI_UX.md) §5 wireframe):
  1. Header: synthetic banner, volunteer name, rev, Sign out.
  2. **Available bundles** — cards for each `open` task: `{pointName} → {shelterName} · {quantity} {sku} · {distanceKm} km` (if distanceKm not null; label "est. one-way"). **Claim** button per card; disabled while that claim is pending ("Claiming…") and while any claim pending. Call `POST /v1/tasks/{taskId}/claim {expectedVersion: task.version}`.
     - Success: refresh (task moves to `mine`, disappears from `open`); notice "Bundle claimed — pick it up and confirm pickup."
     - `409 TASK_ALREADY_CLAIMED`: refresh; banner `"Another volunteer just claimed this bundle."` (with server message optionally); the card disappears after refresh. Do not auto-retry, do not reassign.
     - `409 VERSION_CONFLICT`/`INVALID_TRANSITION`: refresh + banner with message.
     - Empty: "No open bundles right now. New bundles appear when the coordinator approves a plan."
  3. **My tasks** — cards for each `mine` task: route, qty/sku, state badge, time. Actions:
     - `CLAIMED`: **Confirm pickup** button → `POST /v1/tasks/{taskId}/pickup {expectedVersion: task.version}`; success: refresh, notice "Picked up — the shelter confirms receipt."; state becomes PICKED_UP.
     - `PICKED_UP`: text "Waiting for the shelter to confirm receipt."
     - `PARTIALLY_RECEIVED`: `{receivedQty} of {quantity} received` + (`{unresolvedQty} unresolved custody` if > 0) + (`remaining expected` if flag true).
     - `DELIVERED`: "Delivered — {receivedQty} of {quantity} received."
     - `CANCELLED`: "Cancelled by coordinator" (+ `cancelReason` if present).
     - Errors: 409 → refresh + banner; 403 unexpected → banner; otherwise inline.
  4. No stock editing, no delivery confirmation, no claiming for others. Polling makes bundles claimed elsewhere disappear from `open` within ~7s (and on focus).

### Shared behaviors

- Polling pauses when tab hidden; refresh on focus/visibility.
- `401` from any call → clear session → `/`.
- All mutation buttons disabled while pending; no optimistic UI — always refresh after success/conflict.
- Conflict banners dismissible; success notices auto-dismiss (~4s).
- Layout/spacing: single column `max-w-xl` on mobile widths, comfortable on desktop too; touch targets ≥ 44px; inputs full width; `font-size ≥ 16px` on inputs to avoid iOS zoom.
- Accessible: labels tied to inputs (`htmlFor`/id unique per task card, e.g. `received-${task.taskId}`, `remaining-${task.taskId}`), fieldset/legend for radios, status text badges, visible focus rings.
- Consistency of parse: use the same `ApiError` handling and `usePoll` hook as Part 07/08.

### Out of scope

- Coordinator reuse of these pages (coordinator receives via board's Resolve; coordinator can also call receive API but no UI needed — optional: no).
- Push notifications, offline queues, maps/geocoding/addresses, messaging.
- Service worker/PWA.

## Manual acceptance (local)

1. **Two-browser claim race:** sign in as Ravi (`vol-1`) in browser A and Sam (`vol-2`) in browser B (different browser profiles, containers, or one normal + one private window — sessionStorage is per-tab, so two tabs work too). Both show the same 6 open bundles after coordinator approves a plan. Click Claim on the same Oak bundle at nearly the same time in both tabs → exactly one tab shows it under "My tasks" as Claimed; the other shows "Another volunteer just claimed this bundle." and the bundle disappears from Available. Stock numbers on the coordinator board unchanged.
2. Winner clicks **Confirm pickup** → state PICKED_UP; board (coordinator tab) updates within ~7s: north blanket reserved −40, in transit +40, activity PICKUP.
3. **Shelter need change:** sign in as Pine shelter operator (`shelter-c-op`) in another tab → raise blankets requested to 130, check Urgent, Save → notice shows actionable change (90 from 90→? compute: requested 130, delivered 0, committed 40 → actionable 90; before: 100−40=60 → notice "Actionable changed 60 → 90"). Coordinator board draft (if any) becomes STALE after its next poll. Oak's picked-up bundle untouched.
4. **Partial receipt:** sign in as Oak Shelter (`shelter-a-op`) → incoming task for north→Oak 40 blankets PICKED_UP → receipt form: Received `35` of `40`, Remaining expected? **No** → Confirm receipt. Notice "35 delivered, 5 unresolved custody. The coordinator must resolve them; your unmet need reopens for 5." Task shows PARTIALLY_RECEIVED, received 35 of 40, 5 unresolved, no form; Oak need line: delivered 35, committed 0, actionable 65.
5. Coordinator board shows the same numbers; Resolve button available (Part 08). Resolve as RETURNED → stock available +5, unresolved 0.
6. **Partial receipt with remainder expected:** on another picked-up bundle receive 20 with Remaining expected? **Yes** → task PARTIALLY_RECEIVED, 20 of 40 received, 20 still expected; form remains available for the rest; need committed reduced by 20 only. Receive remaining 20 → DELIVERED.
7. **360px viewport** (DevTools device toolbar): both pages single column, no horizontal scroll; inputs and buttons full-width/≥44px; receipt form usable with keyboard only; focus visible.
8. **Polling/visibility:** switch away from the volunteer tab while another actor claims a bundle → on refocus the list refreshes and the claimed bundle is gone.
9. Duplicate safety: submit receipt, then immediately press browser back? Not applicable; instead simulate: with the receipt form open and response lost (stop API right after send is hard) — trust `requestId` reuse: double-clicking Confirm sends once (button disabled); retrying after network error reuses the same `requestId` and if the first succeeded the server returns `DUPLICATE_REQUEST` → banner + refresh without double receipt. Verify by stopping API before submit → network error inline; restart API; the request may or may not have committed — submitting again is safe.
10. 401: delete sessionStorage token → next poll redirects to `/`.

## Exit checklist

- [ ] Two-tab claim race: one winner, loser sees clear message and refreshed list; stock unchanged.
- [ ] Pickup updates stock `reserved → inTransit` and board activity.
- [ ] Partial receipt with remainder not expected shows 35 delivered / 5 unresolved and reopens need by 5; with remainder expected keeps remainder committed; full receipt delivers fully.
- [ ] Shelter view contains no other shelter's ids/names/needs (verify in DevTools network response).
- [ ] Need edit from Pine works and impacts explanation/actionable numbers.
- [ ] `pnpm --filter @grace/web typecheck` and `build` pass (static `out/` includes `/shelter` and `/tasks`).
- [ ] Keyboard-only + 360px acceptance items pass.
- [ ] Committed. Full product now works locally end-to-end.
