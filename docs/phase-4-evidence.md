# Phase 4 evidence — Communications

Phase 4 builds the band plan, the atmosphere, the link budgets, MODCOD choice and the capacity model. Four of its nine gates depend on reference data that is not in this repository, and this file records which of them are met, which are blocked, and what closes each block.

Last updated after `61c12be`.

## What is built, and what proves it

| Work package | Artifact | Tests |
| --- | --- | --- |
| W4.1 Band plan and regulatory | `packages/engine/src/bands/index.ts`: region and service lookups, downlink segment, warnings for an allocation miss, a bad pairing, an over-wide channel, and the Article 21 and 22 flags; `validateBandPlan` | `bands/bands.test.ts`, 13 tests |
| W4.2 Atmosphere | `packages/engine/src/atmosphere/rain.ts`: ITU-R P.838 specific attenuation with injected coefficients, and two injected lookups (P.837, P.839) that report a missing table as a status | `atmosphere/rain.test.ts`, 8 tests |
| W4.3 Link budgets | `packages/engine/src/link/index.ts` (Friis, aperture gain, beamwidth, C/N0 cascade) and `link/budget.ts` (line items, EIRP subtotal, C/N0) | `link/link.test.ts` 13, `link/budget.test.ts` 8 |
| W4.4 MODCOD | `packages/engine/src/link/modcod.ts`: strict selection with no epsilon credit and no interpolation, plus the Shannon ceiling | `link/modcod.test.ts`, 8 tests |
| W4.5 Capacity | `packages/engine/src/capacity/index.ts`: the five PRD 4.8 relations, four exact solve-for inverses, fixed point with under-relaxation, Shannon limit | `capacity/capacity.test.ts`, 13 tests |

`pnpm verify` is green at 603 tests plus three expected failures.

## Gate matrix

| Gate | Status | Why |
| --- | --- | --- |
| P4-1 | **Blocked** | ITU-R validation within 0.1 dB needs the full-resolution maps. Neither the maps nor the oracle harness exist here |
| P4-2 | **Blocked** | Needs the bundled 0.5° tables and, for the rain path, the P.618 reduction model. P.838 alone cannot produce a path loss |
| P4-3 | **Blocked** | Needs the twelve verified budgets and the preset tables |
| P4-4 | **Partial** | The selection logic is finished and tested; the ETSI MODCOD table is missing, so no real scheme can be chosen |
| P4-5 | Pass | Four solve-for round trips at 1e-9 relative: users, per-user rate, bandwidth, satellites |
| P4-6 | Pass | Shannon ceiling implemented; inputs above it are a flag, and a fixed point that does not settle reports `converged: false` rather than presenting a last iterate |
| P4-7 | **Blocked** | D78 permits only cited rows to drive a warning, and no cited rows exist yet. Every row is `cited: false` and produces an unverified notice |
| P4-8 | **Partial, stronger** | Margin does not rise as the elevation mask falls, and capacity does not fall as bandwidth, efficiency, beams or satellites grow: 10,000 generated cases each in `link/properties.test.ts`. Rain monotonicity is tested against a stand-in lookup; the real P.837 dependence still cannot be tested without the table |
| P4-9 | **Not measurable yet** | A link-only edit cannot be timed before budgets are wired into the solve, and they cannot be wired without an atmospheric loss |

Four pass or are partial on logic alone, five are blocked on data. That split is the honest state of the phase: the engine side of each gate is built and tested to the point where data is the only missing input.

## What closes each block

| Block | Closing condition |
| --- | --- |
| ITU-R tables (P4-1, P4-2) | The eight tables generated offline from the ITU-R maps, as CBT1 files with checksums |
| P.618 path model (P4-2) | A checked copy of the recommendation, implemented and compared against the validation examples |
| MODCOD table (P4-4) | The ETSI EN 302 307-2 rows plus the direct-to-device curves, as a CBT1 table |
| Twelve budgets and presets (P4-3, P4-9) | The verified spreadsheet and the terminal and gateway preset rows |
| Cited band rows (P4-7) | A person with access to the Radio Regulations checking each row and recording its citation |

Each is also listed in `docs/user-inputs-needed-v1.md` with what it unblocks.

## Decisions this phase added

| Decision | Content |
| --- | --- |
| D78 | A band row drives a regulatory warning only when it is cited; uncited rows emit an unverified notice, and `validateBandPlan` rejects a cited row without its footnote |

## Deliberately not built

- **The P.618 reduction model.** Writing it from memory is the failure this project has already paid for twice. `lookupRain` returns `table-missing` instead of a clear-sky zero, so no design can claim no rain loss because a table failed to load.
- **Any atmospheric default.** `computeLinkBudget` requires the atmospheric loss as an input rather than defaulting it to zero.
- **Aperture efficiency defaults.** `parabolicGainDbi` requires an efficiency, because the number belongs to the antenna preset that cites it.

## Phase 4 close, under D79

Phase 4 closes with four gates met and five recorded as blocked on data, which is the criterion D79 sets: the reason is absent data, the closing condition names the artefact, and the engine side is built and tested so data is the only missing input.

| Gate | Status | The missing artefact |
| --- | --- | --- |
| P4-1 | Blocked | Full-resolution ITU-R maps and the oracle harness |
| P4-2 | Blocked | The 0.5° bundle, and a checked P.618 for rain paths |
| P4-3 | Blocked | Twelve verified budgets, terminal and gateway presets |
| P4-4 | Partial | The ETSI MODCOD table; the ordering is finished |
| P4-5 | Met | Four solve-for round trips at 1e-9 relative |
| P4-6 | Met | Shannon ceiling and non-convergence status |
| P4-7 | Blocked | Cited band rows, which need a person |
| P4-8 | Partial, stronger | Margin and capacity monotonicity over 10,000 cases each; the P.837 dependence needs the table |
| P4-9 | Not measurable | A link-only edit cannot be timed before budgets carry an atmospheric loss |

**Caution the oracle asked for:** the monotonicity test uses a stand-in rain lookup whose shape is the test's, not P.837's. It is never cited as meeting P4-8, and the evidence keeps calling it a stand-in.

**Ranked data effort**, from D79: MODCOD table first, presets second, the ITU-R bundle with P.618 third, cited band rows fourth.

**At V1, if these are still blocked:** the link panel shows an `atmosphere unavailable` state and suppresses feasibility claims, the gates appear as manual gates, and no design is presented as feasible on data that was not there.
