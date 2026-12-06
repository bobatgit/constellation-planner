# Constellation Planner

Sizes a satellite constellation from a coverage map, a coverage rule, an orbit choice and a communications requirement — in under a second — then confirms the answer with an orbit simulation in the background.

Every number in the app is traceable to its formula, inputs, assumptions and published reference. The maths is open source so anyone can check how a result was reached.

| Item | Decision |
| --- | --- |
| Status | Phase 0 (foundations). No features are usable yet |
| Licence | GPL-3.0 for code; bundled data keeps its own licence, see [NOTICE](NOTICE) |
| Target | Internal network only, browser app, no accounts |
| Stack | TypeScript, React, Vite, Web Workers; V2 adds a Tauri desktop app with a Rust engine |

## Documents

| Document | Purpose |
| --- | --- |
| [PRD.md](PRD.md) | Product requirements, engine formulas, phases and gate tests |
| [docs/phase-0-plan.md](docs/phase-0-plan.md) | Work packages and gate tests for Phase 0 |
| [docs/decisions.md](docs/decisions.md) | Decisions taken, with reasons |

## Development

Prerequisites: Node 22, pnpm 10 (enable with `corepack enable pnpm`), and for the offline data generators `uv` with Python 3.12.

The workspace is built during Phase 0, work package W0.1. Until then only the documents and repository policy exist.

## Repository policy

Large generated data is not committed. The map cut and the place-name index are built by scripts in `tools/generators` and documented in [docs/runbook-data-jobs.md](docs/runbook-data-jobs.md).
