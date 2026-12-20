# Part 10 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Add deterministic opening ledger rows

Files:

- `apps/api/src/seed-fixture.ts`
- `apps/api/src/repo/keys.ts` only if an opening-ID helper is useful; do not reuse command movement IDs.
- `tests/integration/reads.test.ts`
- `tests/integration/views.test.ts`
- `parts/part-03-data/SCOPE.md` seed-count wording (historical scope, consistency update only)

Implementation contract:

1. Define a pure helper taking the seed `now` string and deriving four timestamps by subtracting fixed minute offsets. Parse and format using `Date`/ISO; all rows use the same supplied `now`.
2. Add four `MovementRow`s to the seeded campaign. Use stable IDs such as `opening-stock-point-north-blanket`; preserve command ID formats and verify no collisions with existing movements after plan/task commands.
3. Use seeded actor `coordinator`, role `COORDINATOR`, type `RECEIVE_STOCK`, point/SKU/quantity matching each stock row, all-zero `bucketDeltas` except `available: quantity`, and an honest note that identifies an opening batch without naming a real donor.
4. Stagger seeded stock/need timestamps with deterministic offsets; seed `createdAt` and `updatedAt` consistently. Keep meta `updatedAt = now`, revision 1, all stock buckets and demand counters unchanged.
5. Assert the full fixture item count is 19 and that all four opening movement IDs are unique. Explicitly assert opening movements do not mutate stock rows or summaries.

Tests:

- `tests/integration/reads.test.ts`: replace empty activity expectation with four opening movements; assert types, notes, actor/role, positive available delta, other bucket deltas zero, ordering, and all occurred timestamps precede meta `asOf`.
- `tests/integration/views.test.ts`: seeded board starts with four activity entries.
- Add a focused seed-fixture unit test if needed under `apps/api/test/seed-fixture.test.ts`: stable IDs and same output for the same `now`, 19 campaign items, distinct timestamps.
- Keep existing movement command tests: opening IDs must remain distinct after generated plan, task, and receive movements.

Verify:

```bash
pnpm --filter @grace/api typecheck
pnpm test
pnpm test:integration
```

## Step 2 — Make client freshness legible

Files:

- `apps/web/src/lib/format.ts`
- `apps/web/src/lib/format.test.ts`
- `apps/web/src/components/layout/app-header.tsx`
- `apps/web/src/components/layout/app-header.test.tsx` (new)
- `apps/web/src/components/board/board-view.tsx`
- `apps/web/src/components/shelter/shelter-view.tsx`
- `apps/web/src/components/volunteer/volunteer-view.tsx`

1. Add a small pure relative-time formatter with explicit future/invalid handling and useful buckets (seconds, minutes, hours); test boundaries without requiring a new date library.
2. Add a `LiveFreshness` component (or a focused header subcomponent) taking the client `lastUpdatedAt`, not `campaign.asOf`. Use a one-second or modest interval only while mounted; clear it on cleanup. Mark the full date with `<time dateTime>` and a localized human-readable `title`; the visible value is `Live · updated Xs ago`.
3. If no successful fetch has occurred, show `Connecting…` / no freshness label. On poll errors, retain the last known successful time and keep the existing error banner; never advance freshness from a failed request.
4. Add revision props where available. Volunteer reads do not include revision, so do not invent one; freshness still works there.

## Step 3 — Detect changes from polling without false alerts

Files:

- `apps/web/src/lib/polling.ts`
- `apps/web/src/lib/polling.test.ts` (new or extend existing test location)
- `apps/web/src/components/board/board-view.tsx`
- `apps/web/src/components/shelter/shelter-view.tsx`
- `apps/web/src/components/volunteer/volunteer-view.tsx`
- `apps/web/src/components/common/poll-change.ts` (new small pure comparison helper, if useful)

1. Preserve `usePoll`'s public data/error/loading/lastUpdatedAt/refresh contract. If it needs a poll-origin callback, distinguish timer/focus poll results from explicit `refresh()` calls; do not make command refreshes look like remote-actor activity.
2. Compare stable domain snapshots between successful background poll results. For the board, compare stock buckets, need counters/flags, task state/version, and newest activity IDs. For shelter/volunteer, compare only what their response contains. A same-revision changed task or changed response must still be detected.
3. Suppress initial-load notifications and changes occurring during an explicit refresh; no cross-tab broadcast or origin attribution is required.
4. Use Sonner for a passive revision change only where the response carries revision. Copy must say another board update was observed, not identify the actor. Existing `NoticeBanner` stays in place for command success/conflict.
5. Add unit tests with a fake fetcher/timers: initial response produces no notice; unchanged poll produces none; background change highlights/notifies; explicit refresh does not; error does not change freshness; cleanup removes listeners/timers.

## Step 4 — Highlight changed values and mount Sonner safely

Files:

- `apps/web/src/components/board/stock-table.tsx`
- `apps/web/src/components/board/need-table.tsx`
- `apps/web/src/components/board/task-table.tsx`
- `apps/web/src/components/board/activity-table.tsx`
- relevant table tests
- `apps/web/src/components/ui/sonner.tsx`
- `apps/web/src/app/layout.tsx`
- `apps/web/src/app/globals.css`

1. Add a bounded “recently changed” identity set from the poll comparison and pass it into affected rows. Use a short CSS class/animation (e.g. muted amber background fade), then clear it; do not alter numbers or announce every cell independently.
2. Keep changed row state keyed by stable IDs (`pointId/sku`, `needId`, `taskId`, `movementId`). Add accessible status text only if necessary; color is not the only signal.
3. Avoid CSS animation when `prefers-reduced-motion: reduce`; tests should assert highlight class/state without depending on timing.
4. Remove `useTheme` from `components/ui/sonner.tsx` and configure `theme="light"` (tokens already use the app's CSS variables). This is deliberately less invasive than adding a `ThemeProvider`.
5. Mount `<Toaster />` once in `RootLayout`, inside `<body>` after children. Add a render/build test or verify static export confirms no provider error.
6. Keep toast copy short and do not toast every row; one revision-level toast per observed background revision change.

## Step 5 — Verify seed and UI behavior

```bash
docker compose up -d dynamodb
pnpm reset:local
pnpm test
pnpm test:integration
pnpm --filter @grace/web typecheck
pnpm --filter @grace/web test
pnpm --filter @grace/web build
```

Manual:

- Open coordinator board and verify four opening rows, live freshness, and unchanged fixture summary.
- In a second coordinator session, receive stock or edit a need; wait for poll and verify one revision toast and transient changed-row highlight.
- Exercise initial loading, failed polling, visibility pause/resume, and a local command refresh to verify no false external-change notice.
- Check 360px and reduced-motion behavior. Confirm `SYNTHETIC DEMO` still appears.

## Pitfalls

- Opening `RECEIVE_STOCK` ledger rows describe the stock fixture; they must not run the receive command or bump revision.
- A fetched-at time is client freshness, while `campaign.asOf` is persisted meta time. Label each accurately.
- A successful explicit refresh after a local command is not evidence of another actor.
- Do not use revision alone for every comparison: volunteer task reads have no revision, and some same-revision state may be relevant.
- Do not add a theme provider merely to satisfy Sonner; current UI intentionally has no global theme provider.
