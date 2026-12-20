# Part 12 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Persist lane distances with plans

Files:

- `packages/contracts/src/views/plan.ts`
- `packages/domain/src/allocator/*` only if the proposal result type owns this field; otherwise enrich at plan creation from the same input
- `apps/api/src/repo/commands/create-plan.ts`
- `apps/api/src/views/mappers.ts`
- `apps/web/src/components/board/plan-fixture.ts`
- contract/domain/API integration tests

Contract:

```ts
type LaneDistance = { pointId: string; shelterId: string; distanceKm: number };
// PlanView.laneDistances: LaneDistance[]
```

1. At plan creation, create one lane-distance row for each unique `(pointId, shelterId)` used by a transfer/bundle, sourced from the exact `distances` matrix passed to the allocator.
2. Persist the field as part of the plan row so later board reads and approved-plan display remain stable even if campaign distance configuration changes.
3. If a used lane has no distance, either omit its lane distance and preserve existing allocator behavior/warning, or surface a typed unavailable representation if contract design requires it. Never silently use 0 as a real estimate.
4. Add a mapper that ensures API `PlanView` returns the persisted rows. Update plan fixtures and all compile-time PlanView constructions.
5. Add tests that every transfer lane has a corresponding distance exactly matching fixture `DISTANCES`, no extra rows are needed, and old rows missing the field are tolerated at read/render boundary.

## Step 2 — Build an accessible route schematic

Files:

- `apps/web/src/components/board/route-schematic.tsx` (new)
- `apps/web/src/components/board/plan-details.tsx`
- `apps/web/src/components/board/route-schematic.test.tsx` (new)
- `apps/web/src/app/globals.css` only for restrained nonessential styling

1. Render a compact SVG with fixed semantic columns for collection points and shelters; place nodes from sorted fixture/plan order, not distance-based geography.
2. Draw one lane per proposed `(pointId, shelterId)` and aggregate its bundle quantity/SKU labels; source km from `plan.laneDistances`. Do not imply lane width is geographic distance unless explicitly labelled schematic.
3. Include `<title>`/`<desc>` and a visible text/list equivalent so screen-reader and non-SVG users can inspect routes. Add `role="img"` only if the equivalent list remains available.
4. Label: `Illustrative routes · synthetic one-way distance proxy (km)`. For absent lane data show `distance unavailable`.
5. Keep the bundle list as the detailed canonical representation; schematic is a visual aid.

## Step 3 — Add per-shelter coverage bars

Files:

- `apps/web/src/components/board/need-table.tsx`
- `apps/web/src/components/board/need-table.test.tsx` or `board-tables.test.tsx`

1. Compute the display percentage from `delivered + committed` over `requested`, capped at 100. For requested 0, show `No request`.
2. Add a semantic `<progress>` or equivalent labelled bar with text `X of Y promised or delivered`; retain exact requested/delivered/committed/actionable values in the existing row.
3. Ensure over-committed cases do not overflow the bar and retain the existing badge; never hide actual counters.
4. Test zero, partial, complete, over-committed, and keyboard/screen-reader naming behavior.

## Step 4 — Group volunteer tasks by collection point

Files:

- `apps/web/src/components/volunteer/open-task-list.tsx`
- `apps/web/src/components/volunteer/open-task-card.tsx`
- `apps/web/src/components/volunteer/task-lists.test.tsx`
- `apps/web/src/components/volunteer/open-task-card.test.tsx`

1. Group open task data by `pointId`/`pointName`, preserving task order within each group.
2. Show each task's existing lane distance and a group summary based on the displayed task distances (document the aggregation: sum of one-way task proxy distances, not an optimized volunteer route or round trip).
3. Retain the one-claim-at-a-time lock across all groups and preserve the same `claimTask` request, conflict refresh, and messaging behavior.
4. Missing distances stay omitted at task level and are excluded from the numeric total with a visible `some distances unavailable` note if relevant.

## Step 5 — Add task and activity filtering/sorting

Files:

- `apps/web/src/components/board/task-table.tsx`
- `apps/web/src/components/board/activity-table.tsx`
- `apps/web/src/components/board/task-table.test.tsx`
- `apps/web/src/components/board/board-tables.test.tsx`

1. Add controlled select/input filters with stable `All …` defaults for state/shelter/SKU and movement type/point/shelter/SKU.
2. Add sort choices. Use deterministic tie-breakers (`index`/`taskId` for tasks; `occurredAt`/`movementId` for activity); quantity sort remains numeric.
3. Apply filters/sort to the currently loaded arrays only. Show `Showing X of Y loaded` and a no-match empty state that does not look like an empty campaign.
4. Keep expanded row details associated by stable ID when filters/sort change; preserve cancel/resolve action eligibility and busy disabling.
5. Add a reset control that returns all filters/sorts to defaults.

## Step 6 — Add mobile bottom workspace navigation

Files:

- `apps/web/src/components/layout/page-container.tsx`
- `apps/web/src/components/layout/page-container.test.tsx` (new)
- `apps/web/src/app/globals.css`

1. Reuse existing `NAVIGATION` definitions and active-section tracking. At narrow breakpoints render a fixed bottom tab bar with icons and concise labels, current state (`aria-current="location"`), and minimum 44px targets.
2. Keep desktop sidebar behavior and avoid duplicate visible nav at the breakpoint boundary.
3. Add `env(safe-area-inset-bottom)` padding and matching main content bottom padding only for workspace layouts; test no tab bar overlays final controls.
4. Keep links disabled until data is ready, with focus-visible styling and no reliance on color alone.
5. Keep motion limited to a small nonessential active indicator and disable it for reduced motion.

## Step 7 — Language pass and verification

Files: touched UI copy/tests in coordinator, shelter, volunteer, and shared layout components. Update only phrases that can be made clearer without changing status semantics.

1. Prefer “collection point” over depot where it improves context, “pickup bundle” for tasks when actor-facing, and explain “committed” as promised but not yet received.
2. Retain exact task-state labels in badges and preserve `SYNTHETIC DEMO` on all pages. Do not describe the project as delivering real aid.
3. Search for claims of maps, optimized routes, real people/donors, delivery before receipt, or shipped deferred features.

```bash
pnpm test
pnpm test:integration
pnpm --filter @grace/web test
pnpm --filter @grace/web typecheck
pnpm --filter @grace/web build
```

Manual: resize to 360px and desktop; tab through filter controls and bottom nav; test one matching/no-match filter combination; verify proposal after a regenerated plan and a plan lacking lane distance.

## Pitfalls

- Route-distance data is not currently in `PlanView`; contract/view persistence is required before UI work. Do not read fixture `DISTANCES` directly from browser code.
- The schematic is a topology illustration, not a geographic map or scaled route.
- Group distance sum is an aggregate of independent one-way proxies, not a volunteer route plan.
- Coverage is delivered + committed divided by request; over-100 values are visually capped but actual numbers remain visible.
- Client filters only cover the records currently returned (board currently returns latest 50 movements).
