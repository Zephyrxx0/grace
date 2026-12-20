# Part 10 — Lived-in Baseline

[← Parts index](../README.md) · Prev: [Part 09](../part-09-web-mobile/SCOPE.md) · Next: [Part 11](../part-11-consequence-history/SCOPE.md)

## Goal

Make the seeded Blanket Run feel like an operation already underway, and make polling visibly trustworthy. Opening stock has a small, readable provenance trail; the coordinator can tell when the board was fetched and whether another actor changed it. No stock, need, or allocator math changes.

## Depends on

Parts 01–09 (seeded API and all three working screens).

## In scope

### Four opening stock movements

- `buildSeedCampaign(now)` includes exactly four `RECEIVE_STOCK` movements, one for each point/SKU stock row:
  - North Depot: blankets 80, jackets 18.
  - South Depot: blankets 40, jackets 12.
- These are **ledger-only opening explanations**. Keep the existing stock rows, `receivedTotal`, availability, need values, summary math, and revision 1 unchanged. Do not apply the movements through the command path or count them as new receipts.
- Use stable, unique IDs with an opening-specific prefix (not any `movementId.*` command format), `actorId: coordinator`, `actorRole: COORDINATOR`, zero deltas except `available: quantity`, and readable notes such as “Opening stock from the winter collection drive.”
- Give each movement a distinct, staggered `occurredAt` before `now` (for example 36, 27, 15, and 6 minutes earlier), and stagger seeded stock/need `createdAt`/`updatedAt` timestamps in a plausible but deterministic order. The campaign meta `updatedAt` remains `now`; all timestamps are ISO strings derived from the one seed argument, not wall-clock calls scattered through the builder.
- Seed item count becomes **19**: 1 meta + 2 points + 3 shelters + 4 stock + 5 needs + 4 movements.
- Initial activity is non-empty and shows the four opening records. No real donors, people, locations, or claims are implied.

### Poll freshness and change feedback

- Keep `usePoll`'s existing fetch timestamp as client freshness (`lastUpdatedAt`); do not represent it as the persisted campaign `asOf`.
- In the coordinator header, show a live freshness label such as `Live · updated 4s ago`; expose the full localized date/time in a `<time dateTime>` and tooltip/title. Use a small elapsed-time interval that cleans up on unmount. On initial load or absent timestamp, show a clear loading/unknown state rather than a fabricated time.
- Detect successful poll changes by comparing the prior and next response, not by revision alone: actor-specific task/volunteer responses may not carry a revision, and same-revision changes must still be observable. Keep a stable snapshot/ref to avoid reporting initial load or the local actor’s immediately completed command as “another actor.”
- Briefly highlight changed rows/values after a poll (e.g. stock, needs, tasks, or activity rows); use a short restrained CSS transition and respect `prefers-reduced-motion`.
- When a changed board revision is observed from a poll (not a command’s explicit refresh), show a concise toast such as `Board updated by another coordinator (version 3).` Keep the revision source authoritative and avoid implying who changed it when identity is unavailable.
- Mount the existing Sonner `Toaster` once in `app/layout.tsx`. `components/ui/sonner.tsx` calls `useTheme()` but there is no `next-themes` provider. Avoid introducing a provider/theme switch for this scope: make the Toaster wrapper use the existing light/default design tokens directly (remove the `useTheme` dependency), and mount it in the root layout. Existing inline `NoticeBanner` remains the source for actionable conflicts and form errors; use toast only for passive poll updates.
- Keep the `SYNTHETIC DEMO` banner visible on all routes.

## Out of scope

- Changing stock or need fixture quantities, revision semantics, command behavior, allocation, or stock conservation.
- Push/websocket notifications, cross-tab messaging, persisted event history beyond the four opening movements, or claiming that a particular person caused an update.
- Global theme provider/dark-mode implementation or a new notification library.
- Consequence previews, lifecycle expansion, route schematic, filters, or mobile navigation (Parts 11–12).

## Manual acceptance

1. Reset and seed. Board starts at revision 1 with unchanged summaries: blankets available 120/requested 300; jackets 30/requested 35.
2. Initial activity contains exactly four `RECEIVE_STOCK` opening rows; each note explains an opening stock batch, actor is the seeded coordinator, timestamps are staggered and older than campaign `asOf`, and bucket deltas are descriptive only.
3. Seed/reset reports 19 items. Running seed twice is still deterministic/idempotent for movement IDs and does not add duplicate rows.
4. Header shows client freshness (including a relative value), full date/time is available accessibly, and it advances while the page is open.
5. A second coordinator changes stock/need in another session: after polling, changed data is briefly highlighted and a passive revision toast appears. Initial load and the current user's command refresh do not produce a false “another actor” toast.
6. Stop/restart API: existing board data remains, connection error is still visible, freshness does not claim a successful new fetch, and polling recovers.
7. At 360px and with reduced motion enabled, no horizontal overflow or persistent animation; synthetic disclaimer remains visible.

## Exit checklist

- [ ] Fixture has four unique, documented opening movements and staggered timestamps, with stock/demand math unchanged.
- [ ] Seed/reset and integration read expectations account for 19 items and non-empty initial activity.
- [ ] Freshness, poll-change detection, row/value highlight, and passive revision toast are tested.
- [ ] Sonner is mounted once with no missing theme-provider dependency.
- [ ] `pnpm test`, `pnpm test:integration`, web typecheck/build pass.
- [ ] Track tags, synthetic-data disclaimer, and no-real-impact language remain intact.
- [ ] Committed.
