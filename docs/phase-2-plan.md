# Phase 2 Implementation Plan — Geometry and coverage engine

Version 1.0 · 6 December 2026 · Companion to `PRD.md` section 14, Phase 2.

The purpose of Phase 2 is one thing: the engine can size a constellation geometrically and prove its coverage with numbers that survive comparison against an independent oracle. No user interface work happens here beyond what Phase 1 already provides.

Phase 2 depends on Phase 0 only, and runs in parallel with Phase 1 (PRD section 14, phase diagram). It needs the table pipeline and the `EngineClient` boundary, not the map or the input forms.

---

## 1. Scope

| In scope | Out of scope (later phase) |
| --- | --- |
| Constants and frames (PRD 4.2) | Conflict rules, candidate generation, trade-off set (Phase 3) |
| Coverage geometry (PRD 4.3) | Any link budget or capacity figure (Phase 4) |
| Sizing: streets of coverage, equatorial ring, GEO slots, dwell density (PRD 4.4) | Payload, bus, ground segment, terminal outputs (Phase 5) |
| Walker atlas generator and runtime lookup (PRD 4.4, 7) | Solver graph, readiness gating, advisor rules (Phase 3) |
| J2 secular propagator (PRD 4.5) | Any map layer or chart (Phase 3) |
| Evaluation grid with clipping (PRD 4.6) | AI tools that wrap the engine (Phase 7) |
| Tier 2 worker pool, spatial hashing, coverage statistics (PRD 4.1, 4.5) | Exports of any kind (Phase 8) |
| Windows-mode search (PRD 4.4) | |
| Golden fixtures and oracle comparison (PRD 15.2, 15.3) | |

## 2. What Phase 0 leaves us

| Asset | Use in Phase 2 |
| --- | --- |
| `packages/tables` CBT1 reader, manifest and SHA-256 (D5, D16) | Holds the Walker atlas, the streets cache and the GEO visibility table |
| `tools/generators` uv project with a pinned `oracles` group (D4, D18) | Orekit and `itur` become real dependencies of the fixture job |
| `tools/scripts/check-fixtures.mjs` two-run hash comparison (P0-4) | Extended to the new geometry fixtures |
| `packages/engine` purity gates (P0-7) | Every module in this phase stays free of DOM, Node and time sources |
| Fixture rule: language-agnostic JSON under `fixtures/` (PRD 16.2) | All oracle comparisons ship as JSON, so V2 Rust passes the same files |
| Schema 1.0.0 `Candidate` shape (PRD 11) | The output of a Tier 1 solve; unchanged in this phase |

## 3. Decisions

These decisions were put to the `oracle` agent through the pi-subagents extension on 6 December 2026. Answers are summarised; the reasoning is the oracle's, the decision is mine.

### 3.1 Oracle consultations

| # | Question | Answer summary | Decision taken |
| --- | --- | --- | --- |
| Q1 | How should the Walker atlas be stored, and where does rounding drift come from? | One table keyed by (T, inclination, latitude bin, N), with the required half-angle quantised to 0.01° in the generator before writing. Per-inclination files only help interpolation, which gate P2-8 does not use; drift comes from storage precision alone | D29 |
| Q2 | What window-mode search keeps Tier 2 inside 10 s (PRD 13.1) without hiding feasible designs? | Take the minimum plane count from streets of coverage, then binary-search satellites per plane, because adding satellites never worsens coverage. Pre-filter on a coarse grid (spacing about the half-angle, 60 s step), then run full settings on survivors | D30 |
| Q3 | Should the Orekit oracle run per push or nightly? | Nightly and on generator change; per push compares against committed JSON fixtures, so no JVM is needed. PRD 15.2 already requires hashed JSON fixtures | D31 |
| Q4 | What reference setup makes P2-6 meaningful rather than easy or flaky? | Same grid definition implemented independently, fixed 30 s step instead of the adaptive one, fixed epoch 2026-01-01T00:00:00Z, 24 h span (72 h for windows), and the reference propagated by numerical J2 in Orekit, never by the engine's own closed form | D32 |

### 3.2 Decisions recorded

| ID | Decision | Consequence |
| --- | --- | --- |
| D29 | Walker atlas is one CBT1 table keyed by (T, inclination, latitude bin, N); required half-angle is quantised to 0.01° at generation | P2-8 compares stored values with brute force at a 0.1° tolerance, so quantisation cannot fail it. Runtime lookup does no interpolation |
| D30 | Windows search is a monotone ladder with a coarse pre-filter | Search cost stays inside the PRD 13.1 Tier 2 budget. Every survivor is still verified at full settings, so no feasible design is hidden |
| D31 | Orekit runs nightly and on generator change; per-push gates compare against committed JSON fixtures | The 10-minute CI budget (PRD 13.1, P0-1) is unaffected. A regression in the oracle itself is caught within a day |
| D32 | P2-6 uses a fixed 30 s step, a fixed epoch and an independently implemented grid | The comparison tests the engine, not its agreement with itself |

### 3.3 Deviation to confirm

PRD section 7 describes the tables as "versioned, compressed binary tables". D5 stores them uncompressed and leaves compression to the HTTP layer. The oracle flagged the wording as a conflict rather than a contradiction, because both readings deliver fewer bytes over the wire.

Recorded as an accepted deviation, with two effects: the table loader needs no decompression step, and a reader that fetches over a plain file path instead of HTTP gets larger files. This is raised as an open question in section 9 rather than decided unilaterally.

## 4. PRD deliverable to artifact map

| PRD section 14, Phase 2 builds | Artifact | Proved by |
| --- | --- | --- |
| Constants and frames (PRD 4.2) | `packages/engine/src/frames/` | P2-1 |
| Coverage geometry (PRD 4.3) | `packages/engine/src/geometry/` | P2-1 |
| Streets of coverage, equatorial ring, GEO slots (PRD 4.4) | `packages/engine/src/sizing/` | P2-2, P2-3, P2-4 |
| Walker atlas generator and lookup (PRD 4.4, 7) | `tools/generators/walker/`, `packages/engine/src/sizing/atlas.ts` | P2-8 |
| Latitude dwell density (PRD 4.4) | `packages/engine/src/sizing/dwell.ts` | P2-9 |
| J2 secular propagator (PRD 4.5) | `packages/engine/src/propagate/` | P2-5, P2-11 |
| Fibonacci grid with clipping (PRD 4.6) | `packages/engine/src/grid/` | P2-9 |
| Tier 2 visibility and statistics (PRD 4.5) | `packages/engine/src/coverage/`, worker pool in `apps/web` | P2-5, P2-6, P2-10 |
| Windows-mode search (PRD 4.4) | `packages/engine/src/sizing/windows.ts` | P2-6, P2-10 |

## 5. Repository additions

```
packages/engine/src/
  frames/          ECI, ECEF, GMST, WGS-84 geodesy
  geometry/        nadir angle, central half-angle, slant range, footprint area, period
  sizing/          streets, ring, geo slots, dwell density, windows ladder, atlas lookup
  propagate/       J2 secular elements, position at epoch, ground track
  grid/            Fibonacci lattice, clipping to targets, cap and coarsening
  coverage/        visibility, per-target statistics, gaps, contacts
  fixtures/        JSON fixture loaders used by tests only
tools/generators/
  walker/          brute-force atlas generator, quantised output
  geometry/        extended with oracle cases from Orekit
  oracles/         Orekit harness, numerical J2 reference
fixtures/geometry/ coverage-golden.json, oracle-j2.json, oracle-rates.json, oracle-mean-elements.json and coverage-oracle.json. `golden-geometry.json` is the Phase 0 generator's file and stays untouched
fixtures/atlas/    atlas spot-check samples
fixtures/coverage/ reference coverage statistics for 10 scenarios
```

## 6. Work packages

Each package ends with `pnpm verify` green, a checkpoint commit, and the gates it owns.

### W2.1 Constants and frames (S)

| Task | Detail |
| --- | --- |
| Constants | WGS-84 semi-major axis 6378.137 km, flattening 1/298.257223563, μ 398600.4418 km³/s², J2 1.08263e-3, Earth rotation 7.2921159e-5 rad/s, c 299792.458 km/s (PRD 4.2) |
| Geodetic to ECEF | WGS-84 ellipsoid positions for ground points (PRD 4.5) |
| ECI to ECEF | Through GMST (PRD 4.5) |
| Purity | No ambient time source: the epoch is always an argument |
| Gate | P2-1 |

### W2.2 Coverage geometry (S)

| Task | Detail |
| --- | --- |
| Nadir angle, central half-angle, slant range | PRD 4.3 formulas, in closed form |
| Footprint area | 2πR_E²(1 − cos λ) (PRD 4.3) |
| Orbital period | 2π√(a³/μ), a = R_E + h (PRD 4.3) |
| Gates | P2-1, P2-11 |

### W2.3 Sizing methods (M)

| Task | Detail |
| --- | --- |
| Streets of coverage | Half-width from cos c = cos λ / cos(π/s); planes from (p − 1)(λ + c) + 2c ≥ π (PRD 4.4) |
| Equatorial ring | s = ⌈π / arccos(cos λ / cos φ_max)⌉, valid when λ > φ_max (PRD 4.4) |
| GEO slots | Visible when cos φ · cos Δlon ≥ cos λ_GEO; greedy placement over target longitudes (PRD 4.4) |
| Latitude dwell density | p(φ) = cos φ / (π√(sin²i − sin²φ)) (PRD 4.4) |
| Gates | P2-2, P2-3, P2-4, P2-9 |

### W2.4 Walker atlas (L)

| Task | Detail |
| --- | --- |
| Generator | Offline brute force over T 1–300, inclination 30–90° in 5° steps plus sun-synchronous, 5° latitude bins, N 1–4 (PRD 7) |
| Storage | One CBT1 table keyed by (T, inclination, latitude bin, N), half-angle quantised to 0.01° (D29) |
| Manifest | id, version, source, generator commit, checksum, per PRD 7 |
| Runtime | Exact lookup, no interpolation (D29) |
| Fallback | Above T = 300, capacity sizing plus Tier 2 search (PRD 17.1) |
| Gates | P2-8, P2-10 |

### W2.5 Propagator (M)

| Task | Detail |
| --- | --- |
| J2 secular rates | Ω̇ and u̇ as in PRD 4.5, closed form, no numerical integration |
| Position | Circular orbit with J2 drift, ECI then ECEF through GMST (PRD 4.5) |
| Time step | min(30 s, minimum contact ÷ 8); 24 h default, 72 h in windows mode (PRD 4.5) |
| Gates | P2-5, P2-11 |

### W2.6 Evaluation grid (M)

| Task | Detail |
| --- | --- |
| Lattice | Fibonacci, near equal area (PRD 4.6) |
| Spacing | min(λ/3, 100 km) (PRD 4.6) |
| Target handling | Zero-radius points stay single points, circles add 8 rim points, corridors become buffered polygons (PRD 4.6) |
| Cap | 5,000 points, coarsen and warn above it (PRD 4.6) |
| Gates | P2-9, P2-10 |

### W2.7 Tier 2 coverage (L)

| Task | Detail |
| --- | --- |
| Worker pool | CPU cores − 1 workers (PRD 4.1) |
| Visibility | Typed-array loops, spatial hashing so each grid point tests only nearby sub-points (PRD 4.5) |
| Statistics | Time covered, satellites in view min/mean/max, gap max/mean/p95, contact duration, contacts per day, worst location (PRD 3.2) |
| Progressive | Coarse grid first, then full, cancellable (PRD 9.3) |
| Gates | P2-5, P2-6, P2-10, P2-11 |

### W2.8 Windows-mode search (M)

| Task | Detail |
| --- | --- |
| Lower bound | Coverage fraction f ≥ t_contact / (t_contact + max gap) (PRD 4.4) |
| Ladder | Minimum planes from streets, then binary search satellites per plane (D30) |
| Pre-filter | Coarse grid, 60 s step, full settings on survivors (D30) |
| Gates | P2-6, P2-10 |

### W2.9 Oracle fixtures and CI (M)

| Task | Detail |
| --- | --- |
| Fixtures | Golden geometry from PRD 15.3, Orekit positions, reference coverage statistics (PRD 15.2) |
| Determinism | Hashed JSON, two-run comparison via the P0-4 script |
| CI | Nightly Orekit job, per-push comparison against committed fixtures (D31) |
| Gates | P2-1, P2-5, P2-6 |

## 7. Gate matrix

| Gate | PRD pass criterion (PRD 14, Phase 2) | Implementation | Source |
| --- | --- | --- | --- |
| P2-1 | Golden geometry values within 10⁻⁶ relative of the oracle | Closed-form comparison against `fixtures/geometry/coverage-golden.json` | PRD 13.2, 15.3 |
| P2-2 | Iridium-like case: global, N = 1, 780 km, ε = 8.2°, polar gives 6 planes × 11 = 66 | Streets of coverage on the golden input | PRD 15.3 |
| P2-3 | Equatorial ring, 8,062 km, ε = 10°, continuous to ±45° gives 6 satellites | Ring sizing formula | PRD 4.4, 15.3 |
| P2-4 | Three GEO slots 120° apart, ε = 10° cover all longitudes to ±50.4° (±0.2°) | GEO slot visibility | PRD 4.4, 15.3 |
| P2-5 | Propagator versus Orekit numerical J2 over 24 h: ≤ 20 km LEO, ≤ 5 km MEO and GEO | Position comparison at fixed epochs | PRD 13.2 |
| P2-6 | Coverage statistics versus reference: max gap ±max(30 s, 2%), time covered ±0.5 pp, 10 scenarios | Fixed 30 s step and fixed epoch (D32) | PRD 13.2 |
| P2-7 | Galileo-like Walker 24/3/1 at 23,222 km, 56° shows ≥ 4 in view everywhere at ε = 10° | Tier 2 over the full grid | PRD 15.4 |
| P2-8 | Atlas spot check: 50 random entries within 0.1° of brute force | Quantised table (D29) | PRD 17.1 |
| P2-9 | Property tests hold over 10,000 cases each | fast-check over the properties in PRD 15.5 | PRD 15.5 |
| P2-10 | Tier 1 geometry ≤ 20 ms; Tier 2 inside the PRD 13.1 budget | Benchmarks on the reference machines (D19) | PRD 13.1 |
| P2-11 | Identical inputs give bit-identical outputs | Two runs compared byte for byte | PRD 13.4 |

## 8. Budgets

| Budget | Limit | Source |
| --- | --- | --- |
| Tier 1 full solve | ≤ 200 ms p95 | PRD 13.1 |
| One input edit | ≤ 100 ms p95 | PRD 13.1 |
| Tier 1 geometry only | ≤ 20 ms | PRD 14, P2-10 |
| Tier 2 verification | ≤ 10 s for 500 satellites × 2,000 points × 24 h at 30 s; ≤ 2 s for ≤ 100 satellites | PRD 13.1 |
| Table load | ≤ 1 s | PRD 4.1 |

Measured on the reference machines recorded in D19, never on the 12-core development host.

## 9. Risks

| Risk | Effect | Control | Source |
| --- | --- | --- | --- |
| Atlas stops at T = 300 | Mega-constellations sized less precisely | Capacity sizing plus Tier 2 search above 300; extend the atlas offline if needed | PRD 17.1 |
| Low-end machines miss the Tier 2 budget | Slow verification | Progressive grid, sampling, adaptive worker count | PRD 17.1 |
| Atlas size grows past the estimate of 3–6 MB | Slow first load | Quantised half-angles and one table (D29); measure after generation | PRD 7 |
| Windows search misses a feasible design | Wrong answer, not just slow | Survivors always re-verified at full settings (D30) | PRD 4.4 |
| Oracle fixtures drift from the engine silently | Gates pass while the engine is wrong | Fixtures regenerated only by a pinned generator; hash compared per push (D31) | PRD 15.2 |
| "Compressed" in PRD 7 read as table-level compression | Rework if the PRD means it literally | Raised as an open question; HTTP-layer compression stands until answered | PRD 7, D5 |

## 10. Exit checklist

1. P2-1 to P2-11 pass, tagged `@gate-P2`, with evidence in `docs/phase-2-evidence.md`.
2. Every geometry value in PRD 15.3 is present in `fixtures/geometry/coverage-golden.json` and matched. (`golden-geometry.json` is the Phase 0 generator's file, compared byte for byte by `check-fixtures.mjs`; the Phase 2 values were kept separate so that check keeps working.)
3. The atlas table loads through `packages/tables` and passes its checksum.
4. `pnpm verify` green; engine purity still holds.
5. The nightly Orekit job is green, and its result is quoted in the evidence file.
6. `docs/decisions.md` records D29 to D32.
7. Phase 3 plan reviewed before Phase 3 starts.

## 11. Open questions

| Question | Proposal | Blocks |
| --- | --- | --- |
| Does PRD section 7 "compressed binary tables" require compression inside the file, or is HTTP-layer compression enough (D5)? | Keep D5; record the reading in the plan and in NOTICE | W2.4 |
| Should the atlas extend beyond T = 300 in this phase, or wait for a real mega-constellation case? | Wait; the PRD 17.1 fallback covers it | W2.4 |
| Which exact epochs for the Orekit comparisons? | Epoch 2026-01-01T00:00:00Z plus four spread across the year, to catch season-dependent geometry | W2.9 |
