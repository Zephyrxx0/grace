# Grace — Blanket Run MVP Documentation

> **Active build baseline · 20 December 2026**  
> This folder is the clean, trimmed documentation set for the hackathon MVP. It supersedes the older specs in [`../docs/`](../docs/) for all implementation work. The older docs remain as reference for deferred features only.

## The product in one paragraph

A seeded volunteer group has donated blankets and jackets at collection points and requests from local shelters. A coordinator generates a fair, explainable allocation proposal and approves it atomically. Approval creates bundles (pickup tasks) with reserved stock. Volunteers claim and pick up bundles; shelters confirm what actually arrived, including partial deliveries. If a shelter changes its need mid-route, in-transit stock stays locked; the coordinator can cancel pre-pickup bundles to release stock and generate a revised proposal.

**Track alignment:** Blanket Run — stock at collection points, shelter asks, claimed pickups, and accurate stock when two volunteers claim the same bundle or needs change mid-route. Built on **Amplify + Lambda + DynamoDB**.

## Documents

| Document | What it covers |
|---|---|
| [PRD.md](PRD.md) | Product scope, personas, requirements, non-goals, success criteria |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Amplify + one API Lambda + DynamoDB; module layout and request flows |
| [DATA_MODEL.md](DATA_MODEL.md) | Single-table DynamoDB design, counters, state machines, transaction recipes |
| [ALLOCATION_ENGINE.md](ALLOCATION_ENGINE.md) | Deterministic allocator, explanation rules, metrics, fixture math |
| [API_SPECIFICATION.md](API_SPECIFICATION.md) | Endpoints, request/response shapes, error codes, auth |
| [UI_UX.md](UI_UX.md) | Four screens, persona flows, error/empty/loading states, mobile behavior |
| [INFRASTRUCTURE.md](INFRASTRUCTURE.md) | AWS resources, IAM, local development, seeding, deployment, teardown |
| [TESTING.md](TESTING.md) | Invariants, critical concurrency/transition tests, acceptance checklist |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Build order, fallback cuts, definition of done |
| [DEMO.md](DEMO.md) | Seeded fixture, three-minute demo script, evidence checklist |
| [parts/README.md](parts/README.md) | **Build parts** — 10 ordered, buildable parts (`part-01-foundation` … `part-10-deploy-demo`), each with `SCOPE.md` + `PLAN.md` |

## MVP at a glance

| Area | Decision |
|---|---|
| Web | Next.js App Router + TypeScript + Tailwind, hosted on AWS Amplify |
| API | One TypeScript Lambda behind API Gateway HTTP API |
| Data | One DynamoDB table, on-demand, conditional writes + `TransactWriteItems` |
| Auth | Seeded demo personas issuing a signed session token; roles enforced server-side |
| SKUs | Blankets (primary) and jackets (same code path, independent pools) |
| Allocation | One deterministic policy: urgent first, then max-min fair share; nearest collection point supplies |
| Async/events | None in MVP — synchronous API calls and simple polling |
| Reports/AI | None — on-screen explanation + movement activity only; AI stays off |

## Non-negotiable core

These are the things that must work; they are never cut:

- Stock conservation and non-negative buckets.
- Atomic claim: two volunteers cannot own the same bundle.
- Atomic approval: stale proposals are rejected with no partial writes.
- Mid-route need changes do not touch picked-up/in-transit stock.
- Partial receipts keep unresolved custody accurate and never fake delivered stock.
- Role and ownership checks on every command.
- Deployed AWS evidence with synthetic data.

## Explicitly out of scope

Multi-tenant organizations, invitations, donors/public needs/pledges, Cognito, Python/OR-Tools solver, SQS/outbox/DynamoDB Streams, S3 artifacts, report exports, Simulation Lab, multi-strategy comparison, AI extraction/narratives, weather, maps, assessments/tiers/outreach/grievances, notifications, PDF/XLSX/imports, offline queue, and batch/lot-level inventory. See [PRD.md](PRD.md#7-non-goals).
