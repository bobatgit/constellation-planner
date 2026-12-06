# Phase 5 Implementation Plan — Payload, bus, ground segment, terminal

Version 1.0 · 6 December 2026 · Companion to `PRD.md` section 14, Phase 5.

The purpose of Phase 5 is to complete the design sheet. After this phase every output in PRD section 3 exists: payload, mass and power with their uncertainty band, gateways with their placement and site diversity, store-and-forward latency and storage, and the end-user device requirements table.

Phase 5 starts only when P4-1 to P4-9 pass (PRD section 14).

---

## 1. Scope

| In scope | Out of scope (later phase) |
| --- | --- |
| Beams, antennas, RF and DC power (PRD 3.5, 4.9) | 3D globe (Phase 6) |
| Eclipse, solar array, battery (PRD 3.6, 4.9) | AI assistance (Phase 7) |
| Mass parametrics, bus fractions, propellant (PRD 3.6, 4.9) | Exports (Phase 8) |
| Gateway placement, capacity, site diversity (PRD 3.7) | Any change to the solver's candidate objectives beyond mass, which is already declared in PRD 5.5 |
| Bent-pipe visibility check in Tier 2 (PRD 14, P5-3) | |
| Store-and-forward latency, storage, gateway contact schedule (PRD 3.2, 3.7) | |
| End-user device requirements with Critical, Recommended and Warning tags (PRD 3.8) | |
| Remaining conflict and advisor rules that need gateway or terminal data (PRD 5.4, 6.2) | |

## 2. What earlier phases leave us

| Asset | Use in Phase 5 |
| --- | --- |
| Propagator and Tier 2 visibility (Phase 2) | Contact windows, eclipse geometry, and the Doppler source |
| Slant range, elevation, beam edge geometry (Phase 2, 4) | Beam size and antenna sizing |
| Link budget with MODCOD and margins (Phase 4) | EIRP, RF power, and the binding link |
| Terminal and gateway presets (Phase 4) | The starting values for the requirement table and gateway antennas |
| Conflict and advisor catalogue (Phase 3, 4) | New rules plug in without new plumbing |
| Trade-off objective "total wet mass" (Phase 3, PRD 5.5) | Mass becomes a scored objective for the first time |

## 3. Decisions

Put to the `oracle` agent through the pi-subagents extension on 6 December 2026.

### 3.1 Oracle consultations

| # | Question | Answer summary | Decision |
| --- | --- | --- | --- |
| Q1 | What greedy variant for gateway set cover lands within 1.3× the integer-program optimum, and what candidate grid is cheap enough for Tier 2? | Classic greedy on marginal cost-effectiveness with lazy re-evaluation, over the 0.25° land-mask cells of PRD 7, pruned to cells within satellite footprint reach of at least one target. That pruning is what keeps the count at a few thousand and makes the 1.3× bound achievable | D41 |
| Q2 | Which parametrics dominate the mass and power error, and how should the chain be ordered to make the P5-1 10% check achievable and auditable? | Order: beams and RF power, then payload mass and power, then bus fraction by class, then propellant last, because propellant needs dry mass. Each step is a named function citing its SMAD table, so a miss can be isolated. The ±30% band from PRD 3.6 applies to the composed result, not to each step | D42 |
| Q3 | Should store-and-forward be event-driven or time-stepped? | Time-stepped, reusing the Tier 2 visibility pass, with delivery events read at pass boundaries. P5-5's "within one time step" fits this exactly, storage integrates per pass and stays within ±1%, and the event-driven simulation remains the offline oracle | D43 |
| Q4 | Should terminal Doppler, slew and delay come from the propagator or closed form, and how is Earth rotation handled? | Doppler and slew from propagator ECEF samples, with Earth rotation included once through GMST. GEO look angles closed-form. The PRD 15.3 golden Doppler of ±46.6 kHz is a closed-form fixture that deliberately ignores Earth rotation, so it is a different fixture from the P5-6 runtime output | D44 |

### 3.2 Decisions recorded

| ID | Decision | Consequence |
| --- | --- | --- |
| D41 | Greedy set cover with lazy re-evaluation over footprint-pruned 0.25° land cells | P5-4 is reachable, and gateway placement is cheap enough to run inside Tier 2 |
| D42 | Mass and power chain ordered beams, payload, bus, propellant, each step a named function | P5-1 can attribute a miss to one parametric; the band stays on the composed figure |
| D43 | Store-and-forward is time-stepped on the existing Tier 2 pass | No second simulation engine, and the P5-5 tolerances follow from the step definition |
| D44 | Terminal dynamics come from propagator samples; the PRD 15.3 Doppler fixture stays separate | P5-6 will not be compared against a fixture that intentionally omits Earth rotation |

### 3.3 Fixture clarification, to avoid a false failure

| Fixture | Earth rotation | Used by | Value |
| --- | --- | --- | --- |
| PRD 15.3 golden Doppler | Ignored, closed form | P2-1 magnitude check | ±46.6 kHz at 550 km, 2 GHz |
| Terminal Doppler output | Included once through GMST | P5-6 | Computed per target and pass |

The two are deliberately different numbers. Mixing them would make a correct implementation look wrong.

## 4. PRD deliverable to artifact map

| PRD section 14, Phase 5 builds | Artifact | Proved by |
| --- | --- | --- |
| Beam and antenna sizing, RF and DC power (PRD 3.5, 4.9) | `packages/engine/src/payload/` | P5-1 |
| Eclipse, solar array, battery (PRD 3.6, 4.9) | `packages/engine/src/power/` | P5-1, P5-2 |
| Mass parametrics, bus fractions, propellant (PRD 3.6, 4.9) | `packages/engine/src/mass/` | P5-1 |
| Gateway placement and capacity (PRD 3.7) | `packages/engine/src/ground/` | P5-3, P5-4 |
| Bent-pipe visibility in Tier 2 (PRD 14) | `packages/engine/src/coverage/feeder.ts` | P5-3 |
| Store-and-forward latency and storage (PRD 3.2, 3.7) | `packages/engine/src/storeforward/` | P5-5 |
| Terminal requirements table (PRD 3.8) | `packages/engine/src/terminal/` | P5-6, P5-7 |
| Remaining rules (PRD 5.4, 6.2) | `conflicts/rules/c06.ts`, `advisor/rules/g04.ts`, terminal parts of G06 and G08 | P5-8 |

## 5. Repository additions

```
packages/engine/src/
  payload/       beam diameter, beam count, aperture, RF power, DC power, feeder bandwidth, storage
  power/         eclipse duration, solar array area and end-of-life power, battery capacity, depth of discharge
  mass/          payload mass, bus fractions by class, propellant, dry and wet mass, mass class
  ground/        candidate pruning, greedy set cover, antennas per gateway, site diversity, contact schedule
  storeforward/  per-pass volumes, delivery latency percentiles, storage
  terminal/      Critical, Recommended and Warning rows per class
tools/generators/
  tables/        mass and power parametrics, density, debris, land mask
fixtures/payload/   SMAD worked examples with per-step expected values
fixtures/ground/    20 small gateway-placement fixtures with the integer-program optimum
fixtures/terminal/  10 cities with expected look angles, Doppler and delay
```

## 6. Work packages

### W5.1 Beams and antennas (M)

| Task | Detail |
| --- | --- |
| Beam size | Ground beam diameter ≈ d × θ_3dB in radians (PRD 4.9) |
| Beam count | 1.2 × served area in the footprint ÷ beam area, hexagonal packing (PRD 4.9) |
| Aperture | From gain and frequency, η_a(πDf/c)² (PRD 4.7, 4.9) |
| Feet | Feeder-link bandwidth and onboard storage for store-and-forward (PRD 3.5) |
| Gate | P5-1 |

### W5.2 RF and DC power (S)

| Task | Detail |
| --- | --- |
| RF power | P_RF = EIRP − G_tx in dBW (PRD 4.9) |
| DC power | P_RF ÷ amplifier efficiency, 0.35 SSPA, 0.60 TWTA (PRD 4.9) |
| Totals | Per beam, per satellite, payload and bus (PRD 3.5, 3.6) |
| Gate | P5-1 |

### W5.3 Eclipse, array and battery (M)

| Task | Detail |
| --- | --- |
| Eclipse | Worst case at β = 0: T_e = (T/π) arccos(√(h² + 2R_E h) / (R_E + h)) (PRD 4.9) |
| Solar array | P_SA from eclipse and daylight power, X_e 0.65 and X_d 0.85 (PRD 4.9) |
| Battery | Capacity from P_e T_e ÷ (depth of discharge × efficiency); depth of discharge from the cycle-life table, LEO 20–30%, GEO 60–70% (PRD 4.9) |
| Gates | P5-1, P5-2 |

### W5.4 Mass and propellant (L)

| Task | Detail |
| --- | --- |
| Chain order | Beams and RF, payload, bus, propellant (D42) |
| Payload mass | From aperture and power, with the SMAD table cited per step (PRD 4.9) |
| Bus mass | Payload fraction by satellite class (PRD 4.9) |
| Propellant | Rocket equation over a ΔV budget: drag make-up from the density table, station-keeping, disposal (PRD 4.9) |
| Band | ±30% on every mass and power figure (PRD 3.6) |
| Gate | P5-1 |

### W5.5 Gateway placement (L)

| Task | Detail |
| --- | --- |
| Candidates | Auto land grid at 0.25°, or user points; fixed gateways always used; exclusion polygons respected (PRD 2.6) |
| Pruning | Cells within footprint reach of at least one target (D41) |
| Selection | Greedy set cover with lazy re-evaluation (D41) |
| Capacity | Antennas per gateway, satellites tracked at once, feeder capacity (PRD 3.7) |
| Diversity | Site-diversity pairs for Ka and V band rain (PRD 3.7) |
| Gates | P5-3, P5-4 |

### W5.6 Bent-pipe visibility (M)

| Task | Detail |
| --- | --- |
| Check | In Tier 2, confirm a satellite sees both the user point and a gateway at each step (PRD 14, P5-3) |
| Flagging | Below 99.9% of steps the target is flagged (P5-3) |
| Rule | C06 switches that target to store-and-forward (PRD 5.4) |
| Gates | P5-3, P5-8 |

### W5.7 Store-and-forward (M)

| Task | Detail |
| --- | --- |
| Method | Time-stepped on the Tier 2 pass, delivery read at pass boundaries (D43) |
| Outputs | Median, 95th percentile and maximum delivery latency; storage requirement (PRD 3.2, 3.5) |
| Schedule | Gateway contact schedule for store-and-forward (PRD 3.7) |
| Gate | P5-5 |

### W5.8 Terminal requirements (M)

| Task | Detail |
| --- | --- |
| Table | One per terminal class, rows tagged Critical, Recommended or Warning exactly as PRD 3.8 |
| Dynamics | Doppler range and rate, slew rate, handover interval from propagator samples (D44) |
| Look angles | GEO fixed look angles per target, closed form (D44) |
| Delay | One-way delay min and max, timing advance (PRD 3.8) |
| Gates | P5-6, P5-7 |

### W5.9 Remaining rules (S)

| Task | Detail |
| --- | --- |
| Conflict | C06 completes with gateway knowledge (PRD 5.4) |
| Advisor | G04 ocean corridors, the terminal-facing parts of G06 and G08 (PRD 6.2) |
| Gate | P5-8 |

## 7. Gate matrix

| Gate | PRD pass criterion (PRD 14, Phase 5) | Implementation | Source |
| --- | --- | --- | --- |
| P5-1 | Solar array, battery and propellant within 10% of SMAD worked examples | Per-step fixtures, D42 | PRD 13.2 |
| P5-2 | Eclipse duration versus an Orekit shadow model within 30 s across a β sweep | Comparison fixture per β | PRD 4.9 |
| P5-3 | Tier 2 confirms a satellite sees both the user point and a gateway for ≥ 99.9% of time steps, else flagged | Feeder visibility pass | PRD 14 |
| P5-4 | Gateway count within 1.3× the integer-program optimum on 20 small fixtures | Greedy with lazy re-evaluation, D41 | PRD 14 |
| P5-5 | Store-and-forward latency within one time step and storage within ±1% of an independent simulation | Time-stepped engine, event-driven oracle (D43) | PRD 3.2 |
| P5-6 | Terminal outputs within 0.1%, angles within 0.05°, for 10 cities | Propagator samples plus closed-form look angles (D44) | PRD 3.8 |
| P5-7 | Every requirement row carries the section 3.8 tag, snapshot match | Row-by-row snapshot | PRD 3.8 |
| P5-8 | An ocean corridor with bent-pipe triggers C06 and switches to store-and-forward | End-to-end fixture from PRD 15.4 | PRD 15.4 |

## 8. Budgets

| Budget | Limit | Source |
| --- | --- | --- |
| Tier 2 verification, including feeder and store-and-forward | ≤ 10 s at 500 satellites × 2,000 points × 24 h | PRD 13.1 |
| Gateway placement | Inside the Tier 1 solve, ≤ 200 ms p95 | PRD 13.1 |
| Mass and power uncertainty | ±30% band on every figure | PRD 3.6 |
| Table load | ≤ 1 s per table | PRD 4.1 |

## 9. Risks

| Risk | Effect | Control | Source |
| --- | --- | --- | --- |
| Mass and power parametrics are coarse | Misleading budgets | ±30% band on every figure, engineer overrides, per-step fixtures | PRD 17.1, 3.6 |
| Land mask and candidate count | Greedy too slow or too poor | Footprint pruning (D41) | PRD 7 |
| Store-and-forward adds a second simulation | Tier 2 budget missed | Reuse the existing pass (D43) | PRD 13.1 |
| Two Doppler fixtures confused | A correct implementation fails review | Explicit fixture table in section 3.3 | PRD 15.3 |
| Gateway set cover quality varies with target spread | P5-4 fails on clustered targets | Fixtures chosen to include clustered and spread cases | PRD 14 |

## 10. Exit checklist

1. P5-1 to P5-8 pass, tagged `@gate-P5`, with evidence in `docs/phase-5-evidence.md`.
2. Every output in PRD section 3 exists, including the terminal requirement table with all three tag kinds.
3. The trade-off set now scores total wet mass (PRD 5.5).
4. `pnpm verify` green; engine purity holds.
5. D41 to D44 recorded in `docs/decisions.md`, including the two-fixture clarification.
6. Phase 6 plan reviewed before Phase 6 starts.

## 11. Open questions

| Question | Proposal | Blocks |
| --- | --- | --- |
| Which SMAD edition do the parametrics cite? | Space Mission Engineering, the edition already named in `NOTICE` | W5.4 |
| ΔV budget table per orbit class | Fixed table per class (drag, station-keeping, disposal), overridable | W5.4 |
| Does a bent-pipe target below 99.9% feeder coverage block export? | No; it is flagged and reported | W5.6, Phase 8 |
