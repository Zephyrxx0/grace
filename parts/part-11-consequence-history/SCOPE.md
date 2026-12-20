# Part 11 — Consequence & History Depth

[← Parts index](../README.md) · Prev: [Part 10](../part-10-lived-in/SCOPE.md) · Next: [Part 12](../part-12-operational-visuals/SCOPE.md)

## Goal

Show the operational consequences of coordinator and shelter actions before they happen, then make the resulting task and movement history inspectable. Preserve the current command APIs, concurrency checks, and accounting rules.

## Depends on

Parts 01–10 (working command flows, opening ledger, polling freshness).

## In scope

### Need edit preview

- In `EditNeedDialog`, preview the entered request against current `delivered` and `committed`: current actionable → projected actionable (`max(0, requested - delivered - committed)`), and whether the edit would become over-committed (`requested < delivered + committed`).
- Label the preview as a client projection and keep the server response authoritative. Warn that committed bundles are not automatically cancelled and picked-up stock remains in transit.
- Update the preview as requested/urgent input changes; urgent changes affect priority, not the quantity formula.

### Receipt outcome projection

- In shelter `ReceiveForm`, preview the entered quantity and Yes/No remainder choice before submit:
  - delivered increases by entered receipt;
  - unresolved is `outstanding - entered` only when remainder is not expected;
  - remaining commitment decreases by entered amount when remainder is expected, or by the full outstanding amount when it is not;
  - actionable need reopens by unresolved units when remainder is not expected.
- Derive current values from `TaskView` and matching `NeedView`; extend component props if necessary. Label the preview as an estimate and keep the response message authoritative.

### Approval consequence summary

- In `ApprovePlanDialog`, summarize proposed quantities by stock source and shelter/SKU, the available→reserved movement, and resulting committed need quantities. Reuse `draft.bundles`, current board stock/need rows, and existing helpers rather than adding server fields.
- Confirm explicitly that approval creates open pickup tasks and is atomic; do not claim an actual delivery.

### Expandable task lifecycle

- Add an accessible expand/collapse detail for each task row showing only lifecycle fields that exist: created/open time from `updatedAt` only where valid, claimed actor/time, pickup time, received quantity/time, unresolved/remaining-expected status, cancellation reason/actor/time, resolve time, and task/plan IDs.
- Do not synthesize a missing event history. Make clear these are current lifecycle milestones from task state, not a full event log.

### Expandable movement details and links

- Activity rows expand to show all nonzero `bucketDeltas`, actor and role, note, exact localized timestamp, and available plan/task references.
- Link task references to the task section/row and plan references to the proposal section; use stable IDs/anchors and do not expose fabricated links when an ID is absent.
- Keep opening stock notes legible and distinguish descriptive opening records from operational command movements.

## Out of scope

- Changing any API command, response contract, transaction, stock/need math, or allocation policy.
- Fabricating task event history, audit claims, donor identities, or delivery outcomes.
- New server-side history storage, exports, notifications, or charts.
- Route maps/schematic, task/activity filtering, or mobile navigation (Part 12).

## Manual acceptance

1. Edit Oak blanket requested 100→90 with no commitments: preview actionable 100→90. With delivered/committed above request, preview warns over-committed and explains no automatic cancellation.
2. On a picked-up 40-unit task, entering 35/No previews 35 delivered, 5 unresolved, 40 commitment released, and 5 units of need reopened. 35/Yes previews 35 delivered, 5 still expected/committed, no unresolved custody.
3. Before approval, source stock and need commitments are summarized from current values and proposed bundles; stale plan remains blocked by existing behavior.
4. Expand a task after claim/pickup/partial receipt/cancel/resolve. Only real fields are shown; no timeline event is invented.
5. Expand opening and command activity rows. Deltas, actor, notes, and relevant links are correct; missing links are omitted.
6. Keyboard users can expand/collapse with a named button and see `aria-expanded`; tables remain usable at narrow widths.

## Exit checklist

- [ ] Need, receipt, and approval dialogs show clearly labelled, correctly calculated previews.
- [ ] Task lifecycle details reflect only available fields and do not imply complete event sourcing.
- [ ] Activity details include deltas, actor, note, timestamp, and valid task/plan links.
- [ ] Tests cover formulas, edge cases, dialog previews, expansions, and links.
- [ ] `pnpm test`, web typecheck/build pass; backend/API contracts remain unchanged.
- [ ] Track tags, synthetic disclaimer, and honest outcome language remain intact.
- [ ] Committed.
