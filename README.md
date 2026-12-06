# Constellation Planner

Sizes a satellite constellation from a coverage map, a coverage rule, an orbit choice and a communications requirement — in under a second — then confirms the answer with an orbit simulation in the background.

Every number in the app is traceable to its formula, inputs, assumptions and published reference. The maths is open source so anyone can check how a result was reached.

| Item | Decision |
| --- | --- |
| Status | Phase 0 complete: workspace, gates and CI. No feature is usable yet |
| Licence | GPL-3.0 for code; bundled data keeps its own licence, see [NOTICE](NOTICE) |
| Target | Internal network only, browser app, no accounts |
| Stack | TypeScript, React, Vite, Web Workers; V2 adds a Tauri app with a Rust engine |

## Documents

| Document | Purpose |
| --- | --- |
| [PRD.md](PRD.md) | Product requirements, engine formulas, phases and gate tests |
| [docs/phase-0-plan.md](docs/phase-0-plan.md) | Phase 0 work packages and gate matrix |
| [docs/phase-1-plan.md](docs/phase-1-plan.md) | Phase 1 work packages and gates |
| [docs/v1-phase-plans.md](docs/v1-phase-plans.md) | Plans for every V1 phase, 1 to 9 |
| [docs/decisions.md](docs/decisions.md) | Decisions taken, with reasons |
| [docs/runbook-data-jobs.md](docs/runbook-data-jobs.md) | How to rebuild the map cut and the place index |

## Workspace

| Package | Contents |
| --- | --- |
| apps/web | React app shell; the map arrives in Phase 1 |
| packages/schema | Project schema 1.0.0, migrations and loaders |
| packages/engine | EngineClient interface and a deterministic stub |
| packages/tables | CBT1 table reader, manifest and checksums |
| packages/ai, packages/exporters | Interfaces only, filled in Phases 7 and 8 |
| services/relay | Fastify service: health endpoint, static hosting with range support |
| tools/generators | uv project for tables, golden fixtures and the deferred data jobs |

## Development

Prerequisites: Node 22, pnpm 12 through corepack, and for the generators uv with Python 3.12.

| Command | Purpose |
| --- | --- |
| pnpm install | Install the workspace |
| pnpm verify | lint, typecheck, unit tests, build and bundle budget |
| pnpm e2e | Playwright shell test |
| node tools/scripts/check-fixtures.mjs | Two generator runs must match (P0-4) |
| pnpm --filter @cp/relay start | Run the relay on port 8080 |

## Repository policy

Large generated data is not committed. The map cut and the place-name index are built by scripts in `tools/generators` and documented in [docs/runbook-data-jobs.md](docs/runbook-data-jobs.md).
