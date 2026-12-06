# Phase 3 Implementation Plan — Solver and live results

Version 1.0 · 6 December 2026 · Companion to `PRD.md` section 14, Phase 3.

The purpose of Phase 3 is the first complete answer. The user adds a target and a coverage type, and a full geometric design appears with its conflicts explained, its alternatives shown, and a background simulation that either confirms it or says what differs. Nothing is exported yet.

Phase 3 starts only when P1-1 to P1-14 and P2-1 to P2-11 pass (PRD section 14).

---

## 1. Scope

| In scope | Out of scope (later phase) |
| --- | --- |
| Reactive solve graph, 150 ms debounce, cancellation (PRD 5.1, 9.3) | Any link budget or capacity figure (Phase 4) |
| Readiness gating R0–R3 and the next-input suggestion (PRD 5.2) | Payload, bus, gateway or terminal outputs (Phase 5) |
| Conflict engine: rules C01–C13, ranked defaults, reordering, override log (PRD 5.3, 5.4) | 3D globe (Phase 6) |
| Candidate generation, Pareto filter, trade-off set, recommendation (PRD 5.5) | AI assistance (Phase 7) |
| Tier 2 orchestration with progressive verification and badges (PRD 5.1, 9.3) | Exports (Phase 8) |
| Advisor cards G01–G10 with Apply previews (PRD 6.1, 6.2) | |
| Layout locks and manual edits (PRD 5.6) | |
| 2D layers: footprints, tracks, heatmaps, uncovered hatching, time scrubber (PRD 9.2) | |
| Audience modes (PRD 6.3) | |

## 2. What earlier phases leave us

| Asset | Use in Phase 3 |
| --- | --- |
| Engine geometry and coverage statistics (Phase 2) | Every candidate is scored with Tier 1 geometry; Tier 2 confirms the winner |
| Walker atlas and sizing methods (Phase 2) | Candidate enumeration reads the atlas; no simulation in the candidate loop |
| `EngineClient` with solve, verify, cancel and progress (D12, PRD 10.2) | The only channel between the UI and the engine |
| Schema `Candidate`, `Override` and `Verification` shapes (PRD 11) | The wire format for the trade-off set and the override log |
| Target geometry and all inputs, persisted (Phase 1) | The solver's only feedstock |
| Attribution, local map and fonts (Phase 1) | The layers in W3.8 are added to the same map |

## 3. Decisions

Put to the `oracle` agent through the pi-subagents extension on 6 December 2026.

### 3.1 Oracle consultations

| # | Question | Answer summary | Decision |
| --- | --- | --- | --- |
| Q1 | Within 5,000 candidates at 20 µs each, what enumeration and dominance strategy gives a genuinely spread Pareto set? | Sweep altitude ascending (69 LEO, 41 MEO, GEO) across inclinations and families, keeping an incremental frontier and de-duplicating identical layouts. The four objectives correlate with altitude, so the final 3–5 must be chosen by crowding distance across altitude gaps, not from the frontier alone. The 20 µs budget means atlas lookup and formulas only, never simulation | D33 |
| Q2 | When two relaxations are equally small, for example C07 where ε or availability could give way, what is the deterministic tie-break? | First the PRD 5.3 rank, then the change that perturbs fewer downstream outputs from the sensitivity pass, then alphabetical input name | D34 |
| Q3 | What coarse-to-full schedule and badge policy avoids flickering without hiding a disagreement? | Coarse grid at spacing ×4 and step ×4 runs immediately; the full grid starts after 150 ms of edit silence. A Tier 2 result is shown only when its inputs hash equals the current document. A stale completion is discarded, and the badge greys rather than reverting to Estimated | D35 |
| Q4 | Where should the advisor Apply preview be computed? | Reuse the finite-difference sensitivity pass behind the "biggest lever" card, cached per card. When an exact figure is needed, one sandboxed Tier 1 solve off the input critical path. Tier 2 is never used for a preview, and the delta is labelled Estimated | D36 |

### 3.2 Decisions recorded

| ID | Decision | Consequence |
| --- | --- | --- |
| D33 | Ascending altitude sweep with an incremental Pareto frontier, crowding distance over altitude gaps, no simulation inside the candidate loop | The 5,000 × 20 µs budget is respected and the set is spread rather than clustered |
| D34 | Conflict tie-break: rank, then sensitivity perturbation count, then alphabetical | Two runs of the same inputs always pick the same relaxation, and the override log can explain it |
| D35 | Badge policy is hash-gated: only results for the current inputs are displayed; stale results are discarded, and the badge greys while a newer run is pending | No flicker, and a real disagreement can never be masked by a stale "Verified" |
| D36 | Apply previews come from sensitivities and cached Tier 1 solves, never Tier 2, and are labelled Estimated | Guidance stays inside the PRD 13.1 edit budget |

## 4. PRD deliverable to artifact map

| PRD section 14, Phase 3 builds | Artifact | Proved by |
| --- | --- | --- |
| Reactive computation graph (PRD 5.1) | `apps/web/src/state/solve.ts` | P3-5, P3-6 |
| Readiness gating and next-best-input (PRD 5.2) | `packages/engine/src/readiness/` | P3-6 |
| Conflict rule engine and override log (PRD 5.3, 5.4) | `packages/engine/src/conflicts/` | P3-1, P3-2 |
| Candidate generator, Pareto filter, recommendation (PRD 5.5) | `packages/engine/src/candidates/` | P3-3 |
| Tier 2 orchestration, progressive and cancellable (PRD 5.1, 9.3) | `packages/engine/src/verify/`, worker pool | P3-4, P3-5 |
| Geometry advisor rules (PRD 6.1, 6.2) | `packages/engine/src/advisor/` | P3-8 |
| Layout locks (PRD 5.6) | `packages/engine/src/locks/` | P3-7 |
| 2D layers and time scrubber (PRD 9.2) | `apps/web/src/map/layers/` | P3-9 |
| Trade-off table and design card (PRD 3.9) | `apps/web/src/results/` | P3-3 |

## 5. Repository additions

```
packages/engine/src/
  readiness/     R0-R3, missing input with the largest Tier 1 effect
  conflicts/     thirteen rules, ranking, reordering, override records, prefer-my-input
  candidates/    enumeration, dominance, crowding distance, weighted recommendation
  verify/        Tier 2 request building, hash gating, difference report
  advisor/       ten rules, card ranking, apply previews
  locks/         fixed fields, resize the rest
apps/web/src/
  state/         solve graph, debounce, cancellation, undo integration
  results/       design card, trade-off table, warnings tab, Explain view hooks
  map/layers/    footprints, ground tracks, satellites-in-view and max-gap heatmaps, hatching
fixtures/conflicts/ one JSON fixture per rule C01-C13, plus thirty clean fixtures
fixtures/advisor/   one JSON fixture per rule G01-G10
fixtures/solver/    1,000 generated scenarios for P3-3
```

## 6. Work packages

### W3.1 Reactive solve graph (M)

| Task | Detail |
| --- | --- |
| Debounce | 150 ms after the last edit (PRD 5.1, 9.3) |
| Cancel | A new edit cancels a running solve; no stale result is shown (PRD 5.1, P3-5) |
| Progress | Tier 1 then Tier 2 progress reaches the badge ring (PRD 9.3) |
| Gate | P3-5, P3-6 |

### W3.2 Readiness (S)

| Task | Detail |
| --- | --- |
| Levels | R0 to R3 exactly as PRD 5.2, with the produced outputs per level |
| Next input | The missing input with the largest effect on satellite count, mass or margin (PRD 5.2, 6.1) |
| Gate | P3-6 |

### W3.3 Conflict engine (L)

| Task | Detail |
| --- | --- |
| Rules | C01 to C13 with trigger, default resolution and the alternative offered (PRD 5.4) |
| Ranking | Ranks 0 to 7; physics never relaxed; a specific number beats a category; the smallest change wins (PRD 5.3) |
| Override record | The input that gave way, old and new value, reason, and the alternative (PRD 5.3) |
| Prefer my input | Moves that input above the one that beat it and re-solves (PRD 5.3, P3-7) |
| Tie-break | Rank, then perturbation count, then alphabetical (D34) |
| Gates | P3-1, P3-2, P3-7 |

### W3.4 Candidates and the trade-off set (L)

| Task | Detail |
| --- | --- |
| Enumeration | LEO 300–2,000 km in 25 km steps, MEO 5,000–25,000 km in 500 km steps, GEO; inclinations derived from target latitudes, polar 86–90°, sun-synchronous, atlas set; families allowed by the orbit choice (PRD 5.5) |
| Budget | 5,000 candidates per solve at 20 µs each (PRD 5.5) |
| Objectives | Total satellites, total wet mass, worst link margin, maximum latency (PRD 5.5) |
| Filter | Non-dominated set only (PRD 5.5) |
| Selection | 3–5 spread by crowding distance (D33) |
| Recommendation | Highest weighted score from the objective weights (PRD 5.5) |
| Gate | P3-3 |

### W3.5 Tier 2 verification (M)

| Task | Detail |
| --- | --- |
| Coarse pass | Spacing ×4, step ×4, started immediately (D35) |
| Full pass | After 150 ms of edit silence (D35) |
| Agreement | Within ±1 plane or ±15%, otherwise "Differs" with the gap and a one-click fix (PRD 13.2, 5.1) |
| Badges | Estimated, Verified, Differs, with the hash gate (D35) |
| Gates | P3-4, P3-5 |

### W3.6 Advisor (M)

| Task | Detail |
| --- | --- |
| Rules | G01 to G10 with trigger, suggestion and Apply action (PRD 6.2) |
| Cards | Info, Suggestion, Warning or Override, ranked by effect, at most five (PRD 6.1) |
| Apply preview | Engine-computed delta before the click, labelled Estimated (PRD 6.2, D36) |
| Sensitivity | Finite differences on Tier 1 for the "biggest lever" card (PRD 6.1) |
| Gate | P3-8 |

### W3.7 Locks (S)

| Task | Detail |
| --- | --- |
| Fixed fields | Planes, satellites per plane, altitude, inclination (PRD 5.6) |
| Re-solve | Locked fields stay fixed, the rest is resized, Tier 2 re-verifies (PRD 5.6) |
| Gate | P3-7 |

### W3.8 2D layers and scrubber (L)

| Task | Detail |
| --- | --- |
| Layers | Footprints at the scrubber time, ground tracks, satellites-in-view heatmap, max-gap heatmap, uncovered hatching, gateway and feeder links (PRD 9.2) |
| Colour | Colour-blind-safe viridis scale (PRD 9.4) |
| Time | Scrubber shared with the future globe; 24 h default, 72 h in windows mode (PRD 4.5) |
| Gate | P3-9 |

### W3.9 Audience modes (S)

| Task | Detail |
| --- | --- |
| Engineer | Full statistics, formulas on hover, every line (PRD 6.3) |
| Business | Plain-language summary first, fewer numbers, decision cards prominent (PRD 6.3) |
| Hobbyist | Amateur band presets and small-satellite mass classes noted (PRD 6.3) |

### W3.10 Rule catalogue reference

Every rule id from the PRD, with its trigger and its resolution, so nothing is left to memory. Conflict rules come from PRD 5.4; advisor rules from PRD 6.2.

| Rule | Trigger | Resolution |
| --- | --- | --- |
| C01 | GEO chosen, some targets beyond GEO visibility at ε_min | Orbit preference gives way to LEO polar or MEO |
| C02 | GEO chosen with windows coverage | No change; note that GEO is always continuous |
| C03 | Throughput above the Shannon limit at the best achievable SNR | Channel width grows to the minimum that fits |
| C04 | Channel width larger than the band allocation | Channel clamps to the allocation, with a warning |
| C05 | Direct-to-device on GEO or MEO with a handheld that does not close | Orbit gives way to LEO |
| C06 | Bent-pipe target with no gateway inside any footprint | That target becomes store-and-forward |
| C07 | Ka or V band, low ε_min, high availability in heavy rain, rain margin above 15 dB | Lower-ranked of ε_min or availability gives way |
| C08 | Minimum contact time longer than the longest pass at the chosen altitude | Altitude rises |
| C09 | Sun-synchronous toggle conflicts with a typed inclination | Inclination set by the sun-synchronous condition |
| C10 | Altitude outside the chosen orbit class range | Orbit class follows the altitude |
| C11 | Throughput basis per point, but no per-point demand given | Total split evenly, marked Assumed |
| C12 | Altitude in the inner radiation belt, about 1,000 to 6,000 km | Warning only |
| C13 | Design exceeds 10,000 satellites | Warning, capacity drivers shown |

| Rule | Trigger | Apply action |
| --- | --- | --- |
| G01 | Target latitude above inclination plus half-angle | Raise inclination to at least φ_max minus half-angle |
| G02 | Ka band at 99.9% or better where the 0.01% rain rate exceeds 50 mm/h | Compare 99.5% availability or Ku band |
| G03 | Altitude in a high-debris band | Show disposal ΔV and alternative altitudes |
| G04 | Bent-pipe needs many gateways because targets are over ocean | Compare store-and-forward for ocean targets |
| G05 | Windows mode met with fewer planes at a higher altitude | Show the smaller design |
| G06 | Direct-to-device uplink is the binding link | Larger satellite receive antenna, or lower uplink rate |
| G07 | Design is capacity-limited | Compare more spectrum against more satellites |
| G08 | LEO or MEO terminal needs tracking | Explain tracking cost and complexity in Business mode |
| G09 | Walker Delta beats Walker Star for the latitude band | Show the Delta alternative |
| G10 | Throughput basis is total, but users are given | Offer the per-user view of the same demand |

## 7. Gate matrix

| Gate | PRD pass criterion (PRD 14, Phase 3) | Implementation | Source |
| --- | --- | --- | --- |
| P3-1 | Every conflict rule fires on its fixture with the expected override and alternative; reordering the ranking flips the outcome | One fixture per rule, C01 to C13 | PRD 5.3, 5.4 |
| P3-2 | Physics never relaxed; a number beats a category; the smallest relaxation is chosen | Direct assertions on the ranking and resolution code | PRD 5.3 |
| P3-3 | Pareto set has no dominated member, size 3–5, recommended has the top weighted score, over 1,000 scenarios | Generated scenarios, dominance check plus weighted score | PRD 5.5 |
| P3-4 | Tier 1 versus Tier 2 within ±1 plane or ±15%, else shown as "Differs" | Comparison per scenario | PRD 13.2 |
| P3-5 | Editing ε live: results ≤ 100 ms p95; no stale result after cancel | Instrumented Playwright drag with timing capture | PRD 13.1 |
| P3-6 | No Compute button: a target plus a coverage type gives a solution within 1 s of the last input | End-to-end run from the empty state | PRD 5.1 |
| P3-7 | "Prefer my input" moves the ranking and re-solves | Rule fixture plus ranking assertion | PRD 5.3 |
| P3-8 | Every advisor rule fires on its fixture and on none of 30 clean fixtures | Fixture pair per rule | PRD 6.2 |
| P3-9 | Map layer visual regression within 0.1% of pixels | Screenshot comparison at fixed epochs and zoom | PRD 9.2 |

## 8. Budgets

| Budget | Limit | Source |
| --- | --- | --- |
| One input edit to updated results | ≤ 100 ms p95 | PRD 13.1 |
| Tier 1 full solve | ≤ 200 ms p95 | PRD 13.1 |
| Tier 2 verification | ≤ 10 s at 500 satellites × 2,000 points × 24 h | PRD 13.1 |
| Candidates | ≤ 5,000 at ≤ 20 µs each | PRD 5.5 |
| 2D map with heatmap | ≥ 50 fps while panning and zooming | PRD 13.1 |

## 9. Risks

| Risk | Effect | Control | Source |
| --- | --- | --- | --- |
| Tier 1 and Tier 2 disagree often | Users stop trusting instant answers | Golden-scenario agreement gate, "Differs" badge with a fix | PRD 17.1 |
| Candidate scoring accidentally calls Tier 2 | Solve time collapses | Enumerated scoring is atlas and formula only; asserted by a timing gate in P3-3 | D33 |
| Visual regression flakiness across GPUs | P3-9 red on unrelated changes | Fixed epochs, fixed zoom, tolerance set at the PRD 0.1% | PRD 14 |
| Badge flicker erodes trust | Users misread a stale "Verified" | Hash gating and greying (D35) | PRD 9.3 |
| Waiting on Phase 1 | Phase 3 cannot start | Phase 3 builds against `EngineClient` and fixtures; only W3.8 needs the real map | PRD 14 |

## 10. Exit checklist

1. P3-1 to P3-9 pass, tagged `@gate-P3`, with evidence in `docs/phase-3-evidence.md`.
2. The three-section answer exists live: design card, trade-off table, warnings.
3. A first answer appears with no Compute button (P3-6).
4. `pnpm verify` green; engine purity holds.
5. D33 to D36 recorded in `docs/decisions.md`.
6. Phase 4 plan reviewed before Phase 4 starts.

## 11. Open questions

| Question | Proposal | Blocks |
| --- | --- | --- |
| Default in-orbit spares | 1 per plane for LEO and MEO, 0 for GEO (PRD 17.2) | W3.4 |
| Does a "Differs" badge block export? | No; it warns and records the gap in the report | W3.5, Phase 8 |
| Number of progress events per solve | Two, one per tier, to keep the worker channel cheap | W3.1 |
