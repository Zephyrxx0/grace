# Part 11 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Preview need edits

Files:

- `apps/web/src/components/board/edit-need-dialog.tsx`
- `apps/web/src/components/board/edit-need-dialog.test.tsx`

1. Add a pure helper for projected actionable and over-commit status using `requested`, `need.delivered`, and `need.committed`; clamp actionable at zero.
2. Render a live preview under the requested field: `Actionable: {current} → {projected}` when changed, otherwise `Actionable remains {projected}`. Add `Urgent priority will be on/off` copy when the checkbox changes.
3. When projected request is below delivered + committed, show a warning that no task is automatically cancelled and picked-up stock stays locked.
4. Do not use `impact` from an old response as the preview input. Keep `doneMessage` and conflict behavior unchanged; response remains authoritative.

Tests: requested lower/equal/higher, zero, over-commit with committed, delivered-only over-commit, urgent-only change, and preview updates before submit.

## Step 2 — Preview receipt outcomes

Files:

- `apps/web/src/components/shelter/receive-form.tsx`
- `apps/web/src/components/shelter/shelter-task-card.tsx`
- `apps/web/src/components/shelter/shelter-view.tsx`
- `apps/web/src/components/shelter/receive-form.test.tsx`

1. Pass the matching need (or the minimum current counters) into `ReceiveForm`; match by `need.shelterId === task.shelterId && need.sku === task.sku`.
2. Derive `outstanding = task.quantity - task.receivedQty`, clamp only for display, and calculate:
   - `newlyDelivered = entered`;
   - `unresolvedAfter = choice === 'no' ? outstanding - entered : 0`;
   - `committedReleased = choice === 'no' ? outstanding : entered`;
   - projected actionable as `max(0, requested - (delivered + entered) - (committed - committedReleased))`, with projected unresolved reopening represented by the existing need formula (for No this equals the unmet amount including unresolved units).
3. Present estimates only after valid quantity and a selected Yes/No. If inputs are invalid/unselected, show a short prompt rather than outputting negative numbers.
4. Show `delivered +{n}`, remaining expected vs unresolved custody, commitment release, and projected actionable. Keep existing success/error behavior and request ID.

Tests: 35/40 Yes, 35/40 No, 40/40, 0 received with either choice, prior partial task, and no preview until choice/valid quantity.

## Step 3 — Summarize approval consequences

Files:

- `apps/web/src/components/board/approve-plan-dialog.tsx`
- `apps/web/src/components/board/proposal-panel.tsx`
- `apps/web/src/components/board/board-view.tsx`
- `apps/web/src/components/board/approve-plan-dialog.test.tsx`

1. Pass the current board `points` and `shelters` (or typed stock/need arrays) into the dialog. Avoid changing contract DTOs.
2. Aggregate bundles by point/SKU for available→reserved and by shelter/SKU for committed changes. Show compact per-row summaries plus the total number of OPEN tasks that approval creates.
3. Use current balances from board data; label projections as “if approved.” Show any source balance insufficient for the displayed plan as a warning, but retain the server's atomic validation and existing stale/insufficient-stock paths.
4. Keep the bundle list and revision copy. Never label reserved as delivered or promise arrival.

Tests: one plan with repeated source/SKU and shelter/SKU entries aggregates correctly; current totals plus proposal are shown; empty plan, stale plan, and approval request behavior unchanged.

## Step 4 — Expand task lifecycle details

Files:

- `apps/web/src/components/board/task-table.tsx`
- `apps/web/src/components/board/task-table.test.tsx`

1. Add an explicit details column/button per task (`Show details` / `Hide details`) with a unique control ID and `aria-expanded`, or use the existing disclosure primitive if it has the required accessible semantics.
2. Render only present lifecycle fields: task ID, plan ID, claimed name/time, pickup time, received count/time, unresolved count, remaining expected flag, cancellation reason/by/time, resolved time, version/update time.
3. Describe current fields as lifecycle details; do not call them a complete chronological audit trail. Do not derive a created timestamp from `updatedAt`.
4. Ensure expansion remains attached to the correct task when polling refreshes/reorders rows; either key expanded state by task ID or safely reset it.

Tests: open/close keyboard operation and field rendering for OPEN, CLAIMED, PICKED_UP, PARTIALLY_RECEIVED, CANCELLED, and resolved task variants; absent optional values omitted.

## Step 5 — Expand activity movement details and links

Files:

- `apps/web/src/components/board/activity-table.tsx`
- `apps/web/src/components/board/board-view.tsx`
- `apps/web/src/components/board/board-tables.test.tsx`
- `apps/web/src/lib/format.ts` and its test only if adding a focused role/absolute-time formatter is useful

1. Keep the compact summary row. Add a details disclosure with exact time, actor display name and role, note, and `formatDeltas()` output including all nonzero stock buckets.
2. Link `taskId` to a stable `#task-${taskId}` anchor in `TaskTable`; link `planId` to the proposal section `#proposal`. Add the task row anchor without altering task identity or API data.
3. When task/plan ID is missing, render plain text or omit that link. Opening stock rows have no task/plan link and show their note.
4. Keep synthetic provenance visible in the row/details and avoid implying an actual donor record.

Tests: movement with both IDs, task only, no IDs (opening record), note omitted/present, actor role, and exact delta display. Assert valid fragment hrefs and matching targets.

## Step 6 — Verify

```bash
pnpm --filter @grace/web test
pnpm --filter @grace/web typecheck
pnpm --filter @grace/web build
pnpm test
```

Manually exercise edit/receipt/approve previews and expand each lifecycle/activity detail with keyboard and mouse. Confirm command payloads are unchanged and no server-side estimates are treated as facts.

## Pitfalls

- For a No receipt, release all outstanding commitment, not just the amount received; unresolved custody reopens the need.
- A Yes receipt leaves the unreceived remainder committed and expected.
- Preview math must use the same counters and clamping semantics as the domain, but remains a client-side projection.
- A task's `updatedAt` is not its creation time. Do not invent an OPEN milestone date.
- Activity notes/actor metadata are optional in the DTO; handle absent values without placeholders that suggest missing facts.
