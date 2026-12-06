# Phase 4 Implementation Plan — Communications

Version 1.0 · 6 December 2026 · Companion to `PRD.md` section 14, Phase 4.

The purpose of Phase 4 is a design that closes its links and sizes its capacity: forward and return link budgets, atmospheric loss at the target location and the availability target, MODCOD choice, a Shannon check, and the capacity graph that can solve for any one unknown.

Phase 4 starts only when P3-1 to P3-9 pass (PRD section 14).

---

## 1. Scope

| In scope | Out of scope (later phase) |
| --- | --- |
| Band plan with allocations by ITU region and regulatory flags (PRD 7) | Payload, bus and power sizing (Phase 5) |
| Atmospheric models P.618, P.676, P.840, P.837 to P.839, P.453, P.836 (PRD 4.7) | Gateway placement and site diversity (Phase 5) |
| Forward and return link budgets, worst case and zenith (PRD 3.3, 4.7) | End-user device requirements table (Phase 5) |
| Bent-pipe composition and direct-to-device (PRD 4.7) | 3D globe (Phase 6) |
| MODCOD selection and the Shannon limit (PRD 4.7) | AI assistance (Phase 7) |
| Capacity model, solve-for, fixed point, trade-off curves (PRD 4.8, 3.4) | Exports (Phase 8) |
| Terminal and gateway presets and overrides (PRD 2.5, 2.6, 7) | |
| Comms conflict rules C03 to C07 and advisor rules G02, G06, G07 (PRD 5.4, 6.2) | |

## 2. What earlier phases leave us

| Asset | Use in Phase 4 |
| --- | --- |
| Slant range, elevation and geometry (Phase 2) | The distance and angle inputs of every link budget |
| Tier 1 solve and candidate scoring (Phase 3) | The link margin becomes one of the four objectives in PRD 5.5 |
| Conflict engine with ranks and override records (Phase 3) | Rules C03 to C07 plug into the same catalogue and log |
| Advisor card pipeline with Apply previews (Phase 3) | Rules G02, G06 and G07 reuse the preview mechanism (D36) |
| CBT1 table pipeline (Phase 0) | The ITU-R maps, MODCOD table, band plan and presets all ship as tables |
| `packages/engine` purity gates (P0-7) | No DOM, no clock, no network: every table arrives as bytes |

## 3. Decisions

Put to the `oracle` agent through the pi-subagents extension on 6 December 2026.

### 3.1 Oracle consultations

| # | Question | Answer summary | Decision |
| --- | --- | --- | --- |
| Q1 | Which ITU-R maps must ship at full resolution for P4-1, and which stay downsampled, given the PRD 7 sizes? | Full resolution belongs to the offline oracle harness only, run through the `itur` extra in `tools/generators` with the ITU-native maps. The browser bundle ships the 0.5° set, about 4–5 MB, because P4-2 asks only 0.5 dB of it. PRD 13.2 defines the two tiers separately, so there is no conflict | D37 |
| Q2 | What happens when the capacity fixed point has not converged after five iterations? | Non-convergence is a status, not a fallback: under-relax each iterate, and if it is still unsettled, mark the result not converged, exclude it from feasibility claims and surface it in Warnings. Never take the last iterate as truth | D38 |
| Q3 | How should MODCOD search handle a boundary case where the next scheme is within noise of the limit? | Strict margin, no epsilon credit: a scheme qualifies only if required Es/N0 plus the full margin target is met. Never interpolate between MODCODs, so "most efficient that meets the margin" is a well-defined ordering | D39 |
| Q4 | What interpolation and caching keeps atmospheric lookup inside 50 ms p95 without breaking the 0.5 dB tolerance? | Precompute per-target loss tables keyed by target, band and availability once per solve. A link-only edit changes band, channel or power, not geography, so only budget lines recompute. Bilinear interpolation over 0.5° stays inside tolerance, verified against oracle fixtures rather than assumed | D40 |

### 3.2 Decisions recorded

| ID | Decision | Consequence |
| --- | --- | --- |
| D37 | Full-resolution ITU-R maps live in the oracle harness; the app ships the 0.5° set | The browser bundle stays near 4–5 MB (PRD 7) while P4-1 still has a 0.1 dB oracle |
| D38 | Non-convergence is a reported status with under-relaxation, never a silent last iterate | P4-6 holds by construction: an unconverged design cannot appear feasible |
| D39 | MODCOD choice uses a strict margin with no epsilon credit and no interpolation | P4-4 is deterministic and reproducible |
| D40 | Per-target atmosphere is cached per solve, keyed by target, band and availability | Link-only edits meet the PRD 13.1 50 ms p95 target |

## 4. PRD deliverable to artifact map

| PRD section 14, Phase 4 builds | Artifact | Proved by |
| --- | --- | --- |
| Band table with allocations and warnings (PRD 7) | `packages/engine/src/bands/`, table `bandplan` | P4-7 |
| ITU-R models with bundled maps (PRD 4.7) | `packages/engine/src/atmosphere/`, tables `p837`, `p839`, `p840`, `p836`, `p453`, `p1510`, `p838coef`, `p676coef` | P4-1, P4-2 |
| Forward and return link budgets (PRD 3.3, 4.7) | `packages/engine/src/link/` | P4-3, P4-9 |
| MODCOD and Shannon (PRD 4.7) | `packages/engine/src/link/modcod.ts`, table `modcod` | P4-4, P4-6 |
| Capacity graph and solve-for (PRD 4.8, 3.4) | `packages/engine/src/capacity/` | P4-5 |
| Terminal and gateway presets (PRD 2.5, 2.6) | tables `terminalPresets`, `gatewayPresets` | P4-3 |
| Comms conflict and advisor rules (PRD 5.4, 6.2) | `conflicts/rules/c03..c07.ts`, `advisor/rules/g02,g06,g07` | P3-1, P3-8 extended |

## 5. Repository additions

```
packages/engine/src/
  bands/       allocations by ITU region, up/down pairs, channel presets, PFD and EPFD flags
  atmosphere/  gases, rain, cloud, scintillation, refractivity, per-target evaluation
  link/        free-space loss, C/N0, cascade, antenna gain, beamwidth, pointing, MODCOD, Shannon
  capacity/    active users, peak demand, per-beam and per-satellite capacity, solve-for, fixed point
  presets/     terminal and gateway classes with overrides
tools/generators/
  itu/         full-resolution oracle harness using itur and the ITU validation examples
  tables/      converters for the eight ITU-R tables plus MODCOD, band plan and presets
fixtures/link/     12 verified link budgets, per line item
fixtures/capacity/ solve-for round trips and trade-off curve samples
fixtures/itu/      validation example inputs and expected attenuations
```

## 6. Work packages

### W4.1 Band plan and regulatory (M)

| Task | Detail |
| --- | --- |
| Allocations | FSS, MSS, BSS, amateur-satellite and others by ITU region (PRD 7) |
| Pairs and presets | Up and down frequency pairs, typical channel widths, polarisation default (PRD 2.4, 7) |
| Limits | Article 21 PFD limits and Article 22 EPFD flags (PRD 7) |
| Warnings | Allocation and filing warnings per region (P4-7) |
| Gate | P4-7 |

### W4.2 Atmosphere (L)

| Task | Detail |
| --- | --- |
| Free-space and gas | P.676 gases, P.453 refractivity (PRD 4.7) |
| Rain | P.837 rain rate, P.838 specific attenuation, P.839 rain height, P.618 total (PRD 4.7) |
| Cloud and scintillation | P.840 cloud liquid water, P.618 scintillation (PRD 4.7) |
| Water vapour | P.836 (PRD 4.7) |
| Per-target cache | Keyed by target, band, availability (D40) |
| Gates | P4-1, P4-2, P4-8 |

### W4.3 Link budgets (L)

| Task | Detail |
| --- | --- |
| Losses | L_fs = 20 log10(4π d f / c), plus atmospheric, polarisation and pointing (PRD 4.7) |
| Signal quality | C/N0 = EIRP − L_fs − L_atm − L_pol − L_point + G/T + 228.6 (PRD 4.7) |
| Cascade | Inverse sum of C/N up, C/N down and C/I (PRD 4.7) |
| Cases | Worst case at ε_min and beam edge, and typical at zenith, forward and return (PRD 3.3) |
| Link types | Bent-pipe composition and direct-to-device (PRD 4.7) |
| Gates | P4-3, P4-6, P4-9 |

### W4.4 MODCOD and Shannon (M)

| Task | Detail |
| --- | --- |
| Table | DVB-S2X, NR-NTN, LTE-M and NB-IoT curves (PRD 7) |
| Selection | Most efficient scheme meeting the margin, strict, no interpolation (D39) |
| Throughput | Symbol rate = channel width ÷ (1 + roll-off); throughput = symbol rate × efficiency (PRD 4.7) |
| Shannon | Every link checked; violations flagged and never shown as feasible (PRD 4.7, P4-6) |
| Gates | P4-4, P4-6 |

### W4.5 Capacity (L)

| Task | Detail |
| --- | --- |
| Demand | Active users = users × activity; peak demand from rate, per-point demand or total (PRD 4.8) |
| Capacity | Per beam with reuse factor, per satellite with the power limit, per region (PRD 4.8) |
| Solve-for | Users, per-user rate, total bandwidth or satellite count (PRD 4.8, 3.4) |
| Fixed point | At most five iterations with under-relaxation; non-convergence reported (D38) |
| Curves | Users versus rate, bandwidth versus users, satellites versus bandwidth (PRD 3.4) |
| Gate | P4-5 |

### W4.6 Presets (S)

| Task | Detail |
| --- | --- |
| Terminals | Handheld, IoT module, portable and fixed flat panel, VSAT dish; gain, power, G/T, noise figure, maximum EIRP, tracking (PRD 2.5, 7) |
| Gateways | Diameter, G/T, EIRP, satellites tracked at once, per band (PRD 2.6, 7) |
| Overrides | Every preset value overridable, recorded as an override (PRD 2.5) |
| Gate | P4-3 |

### W4.7 Comms rules (M)

| Task | Detail |
| --- | --- |
| Conflict rules | C03 Shannon, C04 allocation, C05 direct-to-device, C06 gateway, C07 rain margin (PRD 5.4) |
| Advisor rules | G02 rain alternatives, G06 uplink binding, G07 capacity trade (PRD 6.2) |
| Gates | P3-1, P3-8 extended with comms fixtures |

### W4.8 Performance (S)

| Task | Detail |
| --- | --- |
| Cache | Per-target atmosphere reused across edits (D40) |
| Budget | Link-only edit ≤ 50 ms p95 including lookups (PRD 13.1) |
| Gate | P4-9 |

### W4.9 Properties (S)

| Task | Detail |
| --- | --- |
| Monotonicity | Rain loss does not fall as availability rises; margin does not rise as ε_min falls (PRD 15.5) |
| Cases | 10,000 each |
| Gate | P4-8 |

## 7. Gate matrix

| Gate | PRD pass criterion (PRD 14, Phase 4) | Implementation | Source |
| --- | --- | --- | --- |
| P4-1 | ITU-R validation examples within 0.1 dB using full-resolution maps | Oracle harness in `tools/generators/itu`, D37 | PRD 13.2 |
| P4-2 | Same cases within 0.5 dB using the bundled 0.5° maps, deviation documented | Bundled tables, deviation recorded per model | PRD 13.2 |
| P4-3 | Twelve link budgets against a verified spreadsheet, within 0.1 dB per line item | Fixtures covering L, S, Ku, Ka, V; LEO, MEO, GEO; direct-to-device | PRD 13.2 |
| P4-4 | Chosen MODCOD is the most efficient meeting the margin, on every table case | Strict ordering, no interpolation (D39) | PRD 4.7 |
| P4-5 | Capacity solve-for round trips within 10⁻⁹ relative, for every unknown | Four unknowns, closed loop | PRD 4.8 |
| P4-6 | Inputs above the Shannon limit are flagged and never shown as feasible | Shannon check plus non-convergence status (D38) | PRD 4.7 |
| P4-7 | Regulatory warnings correct for allocation cases in ITU Regions 1, 2 and 3 | Band table fixtures per region | PRD 7 |
| P4-8 | Rain loss non-decreasing with availability; margin non-increasing as ε_min falls, 10,000 cases each | Property tests | PRD 15.5 |
| P4-9 | Link-only edit ≤ 50 ms p95 including ITU-R lookups | Cache per solve (D40) | PRD 13.1 |

## 8. Budgets

| Budget | Limit | Source |
| --- | --- | --- |
| Link-only edit | ≤ 50 ms p95 | PRD 13.1 |
| One input edit to results | ≤ 100 ms p95 | PRD 13.1 |
| Tier 1 full solve | ≤ 200 ms p95 | PRD 13.1 |
| Table load | ≤ 1 s per table | PRD 4.1 |
| Bundled atmospheric tables | about 4–5 MB in total | PRD 7, D37 |

## 9. Risks

| Risk | Effect | Control | Source |
| --- | --- | --- | --- |
| ITU-R map redistribution terms | Maps cannot ship | Resolved in PRD 17.1; cleared for the public repo | PRD 17.1 |
| Handset parameters for direct-to-device vary | Results too optimistic | 3GPP NTN presets, sensitivity guidance, editable overrides | PRD 17.1 |
| Capacity iteration does not converge | Wrong feasibility claim | Under-relaxation, then a reported status (D38) | PRD 4.8 |
| Bundled maps too coarse for a high-availability Ka case | Wrong margin shown | Deviation documented per model and per P4-1 and P4-2 | PRD 13.2 |
| Band table out of date | Wrong regulatory warning | Dated table, update procedure each release | PRD 17.1 |

## 10. Exit checklist

1. P4-1 to P4-9 pass, tagged `@gate-P4`, with evidence in `docs/phase-4-evidence.md`.
2. Forward and return budgets exist for both the worst case and zenith, on every golden scenario.
3. The capacity graph solves for all four unknowns.
4. `pnpm verify` green; engine purity holds.
5. D37 to D40 recorded in `docs/decisions.md`.
6. Phase 5 plan reviewed before Phase 5 starts.

## 11. Open questions

| Question | Proposal | Blocks |
| --- | --- | --- |
| Is the verified spreadsheet oracle published in the repo? | Yes, as a CSV of fixtures without the spreadsheet itself | W4.3 |
| Default roll-off factor per band | 0.20 for DVB-S2X, 0.10 where the band table says so | W4.4 |
| Does a non-converged capacity result block export? | It blocks the "feasible" claim and appears in Warnings and the PDF | W4.5, Phase 8 |
