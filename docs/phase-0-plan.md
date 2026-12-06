# Phase 0 Implementation Plan — Foundations

Version 1.0 · Companion to `PRD.md` section 14, Phase 0.

The purpose of Phase 0 is one thing: a repository where every later phase can add tested code without fighting the toolchain. No user-facing feature is built here beyond an app shell.

---

## 1. Scope

| In scope | Out of scope (later phase) |
| --- | --- |
| pnpm monorepo and strict TypeScript build | MapLibre, drawing tools, imports (Phase 1) |
| CI with lint, typecheck, unit, E2E, bundle-size, fixture jobs | Any geometry, solver or link maths (Phases 2–4) |
| Zod project schema 1.0.0 and migration framework | Builders, gateways, terminal outputs (Phase 5) |
| App shell: layout, theme, empty panels | AI adapters and relay logic (Phase 7) |
| `EngineClient` interface plus a deterministic stub engine | Export writers (Phase 8) |
| Table pipeline: format, manifest, checksum, loader | Full table generation (Phases 2–5) |
| Python fixture generator with pinned versions | Orekit oracle runs (Phase 2 onward) |
| Relay service skeleton, health endpoint, container | Real relay routing (Phase 7) |
| Runbook and scripts for the deferred data jobs | The 10–20 GB map cut and place index runs |

## 2. Decisions taken before coding

| Decision | Choice | Reason |
| --- | --- | --- |
| CI host | GitHub Actions | See `docs/decisions.md` D1. A project decision, not a PRD requirement: the PRD names "CI" without a host, and every job stays a plain `pnpm` command so the host can change |
| Heavy offline data | Defer the runs, ship the scripts | The planet download and GeoNames index are multi-hour jobs; the gate only needs the pipeline to work |
| Python toolchain | `uv` with a pinned Python 3.12 virtual environment | Reproducible hashes for P0-4; known-good wheels for Orekit, `itur` and `sgp4` |
| Package manager | pnpm through corepack, pinned by `packageManager` | Single lockfile, workspace filtering, fast CI |
| Node | 22 LTS, pinned in `.node-version` and `engines` | Matches the development host and Web Worker support |
| Relay framework | Fastify 5 | Small, MIT, built-in body limits, mature static and range support |
| Static serving | The same Fastify process serves the app, the map directory and fonts | One process per container, per PRD section 10.4 |
| Positional data format | Flat little-endian typed arrays behind a JSON header | Readable by Rust with no parser library, per PRD section 16.2 |
| Zone enforcement | `dependency-cruiser` plus a Vitest scan test | Catches transitive imports, which a lint rule alone misses |

Reference machines for the performance budgets are still listed as a proposal in PRD section 13. They are not needed until P2-10 and P9-2, but the choice should be recorded in `docs/decisions.md` during this phase.

## 3. PRD deliverable to artifact map

| PRD Phase 0 deliverable | Artifact | Proved by |
| --- | --- | --- |
| pnpm monorepo | `pnpm-workspace.yaml`, eight packages | P0-1 |
| CI jobs | `.github/workflows/ci.yml` | P0-1 |
| Zod project schema 1.0.0 | `packages/schema/src/project.ts` | P0-2 |
| Migration framework | `packages/schema/src/migrate.ts`, `fixtures/projects/` | P0-3 |
| App shell | `apps/web/src/shell/` | P0-6 |
| `EngineClient` plus stub | `packages/engine/src/client.ts`, `apps/web/src/engine/stubClient.ts` | P0-7, P3-6 later |
| Fixture generator, pinned | `tools/generators/` with `pyproject.toml`, `uv.lock` | P0-4 |
| Table build pipeline | `tools/generators/tables/`, `packages/tables/` | P0-5 |
| Server container | `services/relay/`, `Dockerfile`, `compose.yaml` | manual check plus `/healthz` test |

## 4. Repository tree at the end of Phase 0

```
constellation-planner/
  .github/workflows/ci.yml
  .node-version
  .editorconfig
  .gitattributes
  .gitignore
  LICENSE              GPL-3.0
  NOTICE               initial data attribution stub
  README.md
  package.json         root scripts: lint, typecheck, test, e2e, build, verify
  pnpm-workspace.yaml
  pnpm-lock.yaml
  tsconfig.base.json
  eslint.config.js
  .dependency-cruiser.cjs
  vitest.workspace.ts
  playwright.config.ts
  Dockerfile
  compose.yaml
  docs/
    phase-0-plan.md
    decisions.md
    runbook-data-jobs.md
  apps/web/
    index.html
    vite.config.ts
    src/main.tsx
    src/shell/{TopBar,LeftPanel,CentrePane,RightPanel,theme}.tsx
    src/engine/stubClient.ts
    src/__tests__/shell.spec.ts
    e2e/shell.e2e.spec.ts
  packages/
    schema/            project Zod schema, migrations, units
    engine/            client interface, stub, purity rules only
    tables/            format reader, manifest validation, checksums
    ai/                provider interface placeholder
    exporters/         interface placeholder
  services/relay/      Fastify app, /healthz, static + range serving
  tools/
    generators/        uv project: geometry fixtures, table builders
    scripts/           Node scripts: check-bundle.mjs, check-purity.mjs
  fixtures/
    geometry/golden-geometry.json
    projects/legacy-0.9.0-sample.cplan
    tables/sample-table.bin
```

Placeholders in `packages/ai` and `packages/exporters` exist only so the workspace shape matches PRD section 10.2 and import edges can be enforced from day one. They contain interfaces, no behaviour.

## 5. Work packages

Each work package ends with a checkpoint commit. Numbers are relative sizes, not dates.

### W0.1 Workspace and toolchain (M)

| Task | Detail |
| --- | --- |
| Initialise git | `main` branch, `.gitattributes` with `* text=auto eol=lf`, ignore generated data |
| Root manifest | `packageManager`, `engines`, corepack enable step, `private: true` |
| Workspace file | `apps/*`, `packages/*`, `services/*` |
| TypeScript | `tsconfig.base.json` strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, project references per package |
| Lint | ESLint 9 flat config, typescript-eslint, import ordering |
| Test wiring | `vitest.workspace.ts` per package, `playwright.config.ts` at root |
| Licence files | `LICENSE` (GPL-3.0), `NOTICE` stub listing Natural Earth, GeoNames CC BY 4.0, OpenStreetMap ODbL, ITU-R, CesiumJS |
| Cross-platform scripts | All scripts are Node `.mjs`; no `sh -c` and no `&&` chains that break on cmd.exe |

Acceptance: `pnpm install`, `pnpm lint`, `pnpm typecheck` pass on a clean clone on Windows and Linux.

### W0.2 CI (M)

`ci.yml` runs seven jobs in parallel after one install job with a pnpm store cache.

| Job | Command | Gate |
| --- | --- | --- |
| lint | `pnpm lint` (eslint, dependency-cruiser) | P0-1, P0-7 |
| typecheck | `pnpm typecheck` (`tsc -b`) | P0-1 |
| unit | `pnpm test` (vitest, fast-check) | P0-1, P0-2, P0-3, P0-5 |
| e2e | `pnpm e2e` (Playwright, Chromium in CI; four browsers before P9-3) | P0-1, P0-6 |
| bundle | `pnpm build && node tools/scripts/check-bundle.mjs` | P0-1, initial JS budget |
| fixtures | `uv sync --frozen` then run the generator twice, compare hashes | P0-4 |
| container | `docker build`, start, `curl /healthz`, then a `Range` request expecting 206 | manual check |

Rules: every gate test carries a `@gate-P0` tag; a red gate blocks merge through a branch protection rule on `main`.

### W0.3 Schema and migrations (M)

| Task | Detail |
| --- | --- |
| `ProjectSchema` | Zod 1.0.0 document exactly as PRD section 11: targets, coverage, orbit, comms, terminal, ground, decision, assumed paths, results, meta |
| Units convention | Field names carry units: `km`, `deg`, `mhz`, `bps`, `min` |
| Strictness | `.strict()` on known objects, `.passthrough()` on the document root so unknown fields survive a round trip |
| Migration chain | `migrations: Array<{ from, to, upgrade(doc) }>`, applied in order until `schemaVersion` reaches 1.0.0 |
| Baseline | One pre-1.0 migration registered for the sample file so P0-3 is meaningful |
| Size guard | 50 MB cap enforced in the loader, not the schema |

Acceptance: P0-2 (10,000 fast-check round trips deep-equal) and P0-3 (legacy sample migrates, no field lost).

### W0.4 Engine boundary (S)

| Task | Detail |
| --- | --- |
| `EngineClient` | Methods: `solve(inputs, options)`, `evaluateLayout(layout)`, `linkBudget(params)`, `verify(design)`, `cancel()`, and a progress event stream. All types are pure and serialisable |
| Stub engine | Returns a fixed, deterministic placeholder design marked `estimated: false, verified: false`; never random |
| Purity rules | dependency-cruiser forbids `packages/engine` from importing React, the DOM packages, `apps/*`, or Node built-ins, and forbids browser globals |
| Second net | `tools/scripts/check-purity.mjs` scans engine sources for `window`, `document`, `navigator`, `localStorage`, `Date.now`, `Math.random` |

Acceptance: P0-7 green, and a deliberate violation fails the build.

### W0.5 App shell (M)

| Task | Detail |
| --- | --- |
| Layout | Four regions per PRD section 9.1: top bar, left panel, centre, right panel. Empty states only |
| Theme | CSS custom properties, light and dark, viridis colour tokens reserved for heatmaps |
| Top bar | Project name placeholder, readiness meter R0–R3 (level only), audience mode selector, disabled export and AI toggles |
| Accessibility | Landmarks, heading order, focus-visible ring, 1,280 px primary layout with a 768 px read-only branch |
| Startup guard | No console errors, no network calls to outside hosts |

Acceptance: P0-6, plus initial JS under 1.5 MB gzip in the bundle job.

### W0.6 Table pipeline (M)

Format, deliberately simple so Rust reads it without a library:

```
offset 0   char[4]   magic "CBT1"
offset 4   u32 LE    header length N
offset 8   u32 LE    format version (1)
offset 12  bytes     JSON header, UTF-8, length N:
                     { id, version, source, generatorCommit, checksumSha256, rows, dtype, layout }
offset 12+N         payload: flat little-endian typed array
```

| Task | Detail |
| --- | --- |
| Writer | `tools/generators/tables/write_table.py`: builds header, computes SHA-256 over payload, writes the file |
| Reader | `packages/tables/src/readTable.ts`: validates magic, format version, length and checksum; throws `TableChecksumError` on mismatch |
| Manifest | `data/manifest.json` lists every table with id, version, checksum and dtype; loader refuses a table that is absent from the manifest |
| Fixture | One tiny sample table committed under `fixtures/tables/` for the loader tests |

Acceptance: P0-5, where a single flipped payload byte is rejected with a typed error.

### W0.7 Fixture generator (M)

| Task | Detail |
| --- | --- |
| Toolchain | `tools/generators/pyproject.toml` with pinned `orekit`, `itur`, `sgp4`, `jpype1`; `uv.lock` committed |
| Requirement groups | Base group: geometry only, no JVM. `oracles` extra: Orekit and `itur`, installed from Phase 2 |
| Phase 0 output | `fixtures/geometry/golden-geometry.json` with the eight values of PRD section 15.3, computed in closed form |
| Determinism | Sorted keys, fixed float formatting, no timestamps; the script prints the SHA-256 of the output |
| Recorded hashes | `fixtures/geometry/HASHES.txt` is compared by CI |

Acceptance: P0-4, two runs produce identical hashes.

### W0.8 Relay service and container (M)

| Task | Detail |
| --- | --- |
| Fastify app | `GET /healthz` returns `{ status, version, uptime }`; no request bodies logged; helmet-style headers; global rate limit |
| Static serving | Serves `apps/web/dist`, plus `data/tiles/` and `data/fonts/` when present, with HTTP range support |
| Container | Multi-stage `Dockerfile` on `node:22-alpine`, non-root user, `compose.yaml` with a health check and a bound port for the internal network only |
| Config | Environment-driven port, data path and log level; no secrets |

Acceptance: health endpoint returns 200, a `Range: bytes=0-99` request returns 206, and the container reports healthy in compose.

### W0.9 Deferred data runbook (S)

`docs/runbook-data-jobs.md` documents the two jobs that are not run in this phase, so they are reproducible later:

| Job | Script | Expected size and time |
| --- | --- | --- |
| Map cut | `tools/generators/map/cut_pmtiles.py`: OpenFreeMap weekly planet to zoom 0–12 PMTiles, dated output name | 10–20 GB; several hours; needs 694 GB free disk, currently available |
| Place index | `tools/generators/places/build_index.py`: GeoNames places with population ≥ 1,000, every language, into SQLite FTS5 | 170,391 places, 8.0 MB gzip source |

Both scripts must print their output checksum and never write into git-tracked paths.

## 6. Gate test matrix

| Test | Proves | Implementation | Criterion |
| --- | --- | --- | --- |
| P0-1 | CI works from a clean clone | Full workflow on a fresh clone in a temporary directory | All jobs green under 10 minutes |
| P0-2 | Schema round trip | fast-check generated projects, 10,000 cases | Save then load is deep-equal |
| P0-3 | Migration harness | `fixtures/projects/legacy-0.9.0-sample.cplan` upgraded | No data loss, unknown fields kept |
| P0-4 | Generator reproducibility | Two runs of the geometry generator | Identical hashes |
| P0-5 | Table integrity | Flipped payload byte | Load rejected with `TableChecksumError` |
| P0-6 | App shell | Playwright: load, assert regions, capture console | No console errors, load ≤ 2 s |
| P0-7 | Engine purity | dependency-cruiser plus source scan | No DOM or React import reachable from `packages/engine` |

## 7. Rules enforced from this phase onward

| Rule | Enforcement |
| --- | --- |
| Engine purity | dependency-cruiser zone plus source scan (P0-7) |
| Determinism | No `Math.random` or `Date.now` in the engine; stub engine returns fixed values; geometry generator output is hashed |
| One UI to engine path | The UI imports only `EngineClient`; no direct engine internals |
| Units in names | Schema review; a lint rule rejects bare numeric fields in new schema objects |
| Language-agnostic fixtures | JSON only under `fixtures/`; no TypeScript or Python types in fixture files |
| No generated data in git | `.gitignore` covers `data/`, `*.pmtiles`, generator output folders |

## 8. Exit checklist

Phase 0 is complete when all of the following hold.

1. A clean clone runs `pnpm install`, `pnpm verify` and `docker compose up` without manual steps on Windows and Linux.
2. CI is green on `main`; all seven jobs run in under 10 minutes.
3. P0-1 to P0-7 pass and are tagged `@gate-P0`.
4. `docs/decisions.md` records the eight decisions of section 2 plus the reference machines.
5. `docs/runbook-data-jobs.md` reproduces both deferred data jobs, with checksums.
6. `NOTICE`, `LICENSE` and `README.md` exist and list every data licence planned for V1.
7. `docs/phase-1-plan.md` is drafted for review before Phase 1 starts.

## 9. Risks

| Risk | Effect | Control |
| --- | --- | --- |
| Orekit wheels on Windows or Python 3.12 fail | Fixture generation blocks | Base group needs no JVM; the `oracles` extra is installed and tested from Phase 2, on Linux in CI |
| Playwright browsers inflate CI time past 10 minutes | P0-1 fails | Chromium only in Phase 0; cached browser download; full browser matrix from P9-3 |
| Fast-check 10,000 projects slow CI | P0-1 fails | Small arbitraries, seeded runs, `--shard` if needed |
| 1.5 MB initial JS budget is tight for React shell plus router | Bundle job fails | No router, no map, no chart library in Phase 0; measure early and record the headroom |
| Monorepo type-check cost grows | Slow feedback | Project references with `tsc -b`; per-package Vitest |
| Map and place data become an untested script graveyard | Phase 1 surprises | Runbook with checksums; dry run of both scripts on a small input in Phase 0 |
| Root-level scripts break on cmd.exe | Windows developer friction | Node `.mjs` scripts only; no shell operators in `package.json` |

## 10. Open questions for the lead developer

| Question | Why it matters | Proposal |
| --- | --- | --- |
| Reference machines for the performance budgets (PRD section 13, section 17.2) | Needed before any performance gate | Keep the proposal: Apple M1 16 GB and Intel i5-1240P 16 GB |
| Commit a small PMTiles fixture (about 5 MB) for map tests | Phase 1 needs a file that answers range requests | Commit a 2–5 MB cut of one country, and keep the planet out of git |
| Default in-orbit spares | Needed by Phase 3 candidates | 1 per plane for LEO and MEO, 0 for GEO, per PRD section 17.2 |
| Repository visibility from the first commit | Branch protection and secret scanning differ for public repos | Create it public now, since the release is public and feedback goes to GitHub issues. Tracked as D8 |
