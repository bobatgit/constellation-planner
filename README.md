# Constellation Planner

Sizes a satellite constellation from a coverage map, a coverage rule, an orbit choice and a communications requirement — in under a second — then confirms the answer with an orbit simulation in the background.

Every number in the app is traceable to its formula, inputs, assumptions and published reference. The maths is open source so anyone can check how a result was reached.

| Item | Decision |
| --- | --- |
| Status | V1 release candidate: the engine, the interface, the relay and the exports are built. The performance, load and manual accessibility gates are flagged in [docs/phase-9-evidence.md](docs/phase-9-evidence.md) |
| Licence | GPL-3.0 for code; bundled data keeps its own licence, see [NOTICE](NOTICE) |
| Target | Internal network only, browser app, no accounts |
| Stack | TypeScript, React, Vite, MapLibre, Cesium, Web Workers; V2 adds a Tauri app with a Rust engine, which D28 blocks until six months of field use and CEO approval |

## What works

| Area | What a user can do |
| --- | --- |
| Targets | Draw a point, circle or polygon; add a region or corridor; import GeoJSON, KML or CSV; paste a map link or coordinates; search a place by name |
| Sizing | Get a recommended constellation with a trade-off table, the overrides that were applied, and advisor cards whose effects are computed |
| Verification | Read an Estimated badge until Tier 2 confirms the design, then Verified or Differs, with the measured figure behind the verdict |
| Analysis | Link budgets, MODCOD choice, capacity solve-for, payload power, eclipse, mass chain, gateway cover, feeder visibility, store-and-forward, terminal angles |
| Globe and time | Open a 3D globe on demand, scrub one shared clock, and read the same instant in both views |
| Assistant | Bring your own key, see what would be sent before it is sent, and get suggestions that are re-run through the engine before they are shown |
| Exports | CSV, TLE, OEM in KVN and XML, a static and an animated KMZ, and a report whose numbers are engine tokens |

## What is flagged rather than done

The evidence files say what each phase met and what it did not. The open items are collected in [docs/user-inputs-needed-v1.md](docs/user-inputs-needed-v1.md), and the largest are: the atmospheric tables and the P.618 model, the MODCOD table, the SMAD parametrics, cited band rows, a live model for the assistant's evaluation suite, the Walker atlas, and the reference-machine performance, load and pixel gates.

## Documents

| Document | Purpose |
| --- | --- |
| [PRD.md](PRD.md) | Product requirements, engine formulas, phases and gate tests |
| [docs/phase-0-plan.md](docs/phase-0-plan.md) … [docs/phase-9-plan.md](docs/phase-9-plan.md) | The plan and gate matrix for each phase |
| [docs/phase-1-evidence.md](docs/phase-1-evidence.md) … [docs/phase-9-evidence.md](docs/phase-9-evidence.md) | What each phase met, deferred and found |
| [docs/decisions.md](docs/decisions.md) | Decisions taken, with reasons |
| [docs/feedback-log.md](docs/feedback-log.md) | Feedback severities and triage |
| [docs/runbook-data-jobs.md](docs/runbook-data-jobs.md) | How to rebuild the map cut and the place index |
| [CONTRIBUTING.md](CONTRIBUTING.md) | The rules this project holds itself to |
| [CHANGELOG.md](CHANGELOG.md) | What the release candidate contains |

## Workspace

| Package | Contents |
| --- | --- |
| apps/web | React app shell, map, drawing, inputs, results, globe, assistant and export dialog |
| packages/schema | Project schema 1.0.0, migrations and loaders |
| packages/engine | Pure engine: propagator, coverage, conflicts, candidates, link, capacity, payload, ground |
| packages/tables | CBT1 table reader, manifest and checksums |
| packages/ai, packages/exporters | Provider adapters, tools and guardrails; CSV, TLE, OEM, KML, KMZ and report writers |
| services/relay | Fastify service: health endpoint, static hosting with range support, place search, the LLM proxy |
| tools/generators, tools/scripts | Offline data generators, the gate and release checks, the end-to-end server |

## Development

Prerequisites: Node 22, pnpm 12 through corepack, and for the generators uv with Python 3.12.

| Command | Purpose |
| --- | --- |
| pnpm install | Install the workspace |
| pnpm verify | lint, typecheck, unit tests, build, bundle budget, gate coverage, release and licence checks |
| pnpm e2e | The browser suite against the relay |
| pnpm check:release | The release files, NOTICE licences, and a scan for committed credentials |
| pnpm check:gates | Every phase has a tagged gate test |
| pnpm check:licences | Every dependency is GPL-3.0-compatible |
| node tools/scripts/check-fixtures.mjs | Two generator runs must match (P0-4) |
| pnpm --filter @cp/relay start | Run the relay on port 8080 |

## Repository policy

Reference data is generated offline and shipped as versioned, checksummed tables. The map cut and the place-name index are built by the scripts in `tools/generators` and documented in [docs/runbook-data-jobs.md](docs/runbook-data-jobs.md). No key or generated data set is committed, and `pnpm check:release` enforces that.
