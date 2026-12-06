# Phase 0 gate evidence

Recorded on 6 December 2026 against commit `5480617`.

## Gate results

| Gate | Result | Evidence |
| --- | --- | --- |
| P0-1 CI on a clean clone | Pass | GitHub Actions run 47678342750, seven jobs green |
| P0-2 Schema round trip | Pass | 10,000 fast-check cases, deep-equal, 4.6 s |
| P0-3 Migration harness | Pass | `fixtures/projects/legacy-0.9.0-sample.cplan` migrates, unknown fields kept |
| P0-4 Fixture reproducibility | Pass | Two runs, SHA-256 `f0e4ff52377dcbdb4e273226340cb3d1b1a6f93a7507b8794a439870e58e0a69` |
| P0-5 Table integrity | Pass | Flipped byte, missing manifest entry and bad magic all rejected |
| P0-6 App shell | Pass | Playwright 921 ms, four regions, zero console errors |
| P0-7 Engine purity | Pass | dependency-cruiser 32 modules; source scan 3 files; 5 tests prove a violation fails |

## CI jobs on the green run

`lint`, `typecheck`, `unit`, `e2e`, `bundle`, `fixtures`, `container` — all success. Every gate test carries the tag `@gate-P0`.

## Clean clone on the Windows host

| Step | Result |
| --- | --- |
| `git clone` | commit `5480617` |
| `pnpm install --frozen-lockfile` | 11.9 s |
| `pnpm verify` | lint, typecheck, unit, build, bundle all pass |
| Total | 47 s, no manual steps |

## Bundle

Initial JavaScript 69.1 kB gzip against the 1.5 MB budget: headroom 1,430.9 kB.

## Branch protection on `main`

Required status checks: the seven job names above, strict. Force pushes and deletions refused. Administrators may bypass, so a hotfix is possible without a pull request.

## Exit checklist

| Item | State | Reference |
| --- | --- | --- |
| 1. Clean clone runs install, verify and compose | Pass, compose not run locally (no Docker) | this file, container job |
| 2. CI green under 10 minutes, seven jobs | Pass | run 47678342750 |
| 3. P0-1 to P0-7 tagged and passing | Pass | table above |
| 4. Decisions recorded, reference machines set | Pass | `docs/decisions.md` D1–D19 |
| 5. Data jobs reproducible with checksums | Pass | `docs/runbook-data-jobs.md` |
| 6. NOTICE, LICENSE, README list every data licence | Pass | `NOTICE`, `LICENSE`, `README.md` |
| 7. Phase 1 plan drafted | Pass | `docs/phase-1-plan.md` |

## Known gaps, not blocking Phase 0

- The container files are proven by the CI `container` job, not locally: Docker is not installed on this host (D20).
- Dependency audit on 6 December 2026: 1 high and 7 moderate findings, none critical. An earlier version of this file said 2 high and 10 moderate; that was wrong. PRD section 13.3 blocks release, not Phase 0; findings are cleared or waived in Phase 9 under D59.
