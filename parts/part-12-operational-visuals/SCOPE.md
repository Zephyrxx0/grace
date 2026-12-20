# Part 12 — Operational Visuals, Filters & Mobile

[← Parts index](../README.md) · Prev: [Part 11](../part-11-consequence-history/SCOPE.md) · Next: [Part 13](../part-13-deploy-demo/SCOPE.md)

## Goal

Make routes, shelter coverage, task/activity review, and mobile navigation easier to scan while keeping every visual grounded in the existing operational data. No geographic claims: fixture distances are synthetic one-way proxies.

## Depends on

Parts 01–11 (board, lifecycle details, and consequence previews).

## In scope

### Route schematic and explicit distance data

- Add a small accessible SVG route schematic to proposal details. It visualizes only proposed `Bundle`s, with point/shelter nodes and lanes, labels, quantities/SKU, and synthetic proxy distance. It is not a map, GPS route, scale drawing, or live traffic estimate.
- The current `PlanView` does **not** expose per-lane distances. Resolve this gap explicitly by adding `laneDistances` (pointId, shelterId, distanceKm) to `PlanView` and persisting it with each generated plan; populate from the same campaign distance matrix used by allocator sourcing.
- Update the `AllocationProposal`/`PlanView` contract, plan generation assembly, API view mapper if needed, fixture plan, and integration tests. Verify every transfer lane has exactly one distance row and that it matches `meta.distances`; do not reconstruct route distances in UI from hard-coded fixture values.
- Existing persisted plans without the new field must render a grounded fallback (lane shown without km and a “distance unavailable” label) rather than inventing values.

### Shelter coverage and volunteer grouping

- Add per-shelter coverage bars to coordinator need rows. Coverage is `(delivered + committed) / requested`, capped at 100% for the visual, with explicit text and an accessible label; zero requested displays “No request,” never divide by zero.
- Group volunteer available bundles by collection point and show an aggregate one-way proxy distance summary alongside each lane/task distance. Grouping must be derived from `VolunteerTaskView.distanceKm` and task quantities; do not imply a volunteer route optimizer or round-trip distance.
- Keep bundle-specific claim controls and claim race behavior unchanged.

### Filters and sorting

- Add client-side task filters (state, shelter, SKU) and sort choices (bundle order, route, quantity, updated time) on coordinator tasks.
- Add activity filters (movement type, point, shelter, SKU) and sort choices (newest/oldest, quantity) over the currently returned activity list only. Label this scope; do not claim it filters the entire ledger beyond API limit.
- Preserve accessible control labels, reset/empty states, stable ordering for ties, and expanded-detail identity.

### Mobile navigation and language

- Add a fixed bottom tab bar for workspace anchor navigation at narrow viewports, with safe-area padding, active-section indication, adequate touch targets, and content bottom padding so it never obscures controls. Keep existing desktop sidebar navigation.
- Keep all navigation links mapped to existing sections and hide/disable tabs while initial data is unavailable.
- Make a bounded domain-language copy pass: use “collection point,” “shelter need,” “pickup bundle,” “promised (committed),” and “picked up / in transit” where clear. Retain the exact `SYNTHETIC DEMO` disclaimer and existing status meaning; do not imply real aid delivery.

## Out of scope

- Maps, geocoding, navigation directions, GPS, traffic/time estimates, or real addresses.
- A routing optimizer, round-trip mileage, new allocation policy, or changed task assignment.
- Server-side search/pagination, export, charts, or broad information-architecture changes.
- Changing role permissions, command flows, or the synthetic-data disclaimer.

## Manual acceptance

1. Proposal schematic shows only current proposed bundles and lane distances from plan data. It is legible in SVG, has a text/list equivalent, and is labelled a synthetic one-way proxy.
2. Missing legacy lane distance renders an explicit unavailable state; no distance is inferred in the browser.
3. Need rows show coverage counts and bar; over-100% values cap visually but display truthful delivered/committed counts. Zero request has an explicit no-request state.
4. Volunteer bundles group by point and retain task-level route, distance, quantity, and claim action. Summary makes clear it is a proxy, not a planned volunteer route.
5. Task/activity filters and sorting can be combined, can reset, preserve detail toggles, and show a useful no-match state.
6. At 360px, bottom tabs navigate to existing sections, current section is announced, safe-area inset is respected, and the final page content remains reachable above the bar. Desktop keeps sidebar navigation.
7. Domain-language copy remains accurate and `SYNTHETIC DEMO` is visible on every route.

## Exit checklist

- [ ] Per-lane distance contract is persisted from campaign distances and covered by contract/API/integration tests.
- [ ] SVG is data-driven, accessible, responsive, and clearly labelled synthetic/proxy.
- [ ] Coverage bars, volunteer grouping, and task/activity filters/sorts are implemented and tested.
- [ ] Mobile bottom navigation works with keyboard, screen readers, safe areas, and reduced motion.
- [ ] No geography, route optimization, or deferred-feature claims are introduced.
- [ ] `pnpm test`, `pnpm test:integration`, web typecheck/build pass.
- [ ] Committed.
