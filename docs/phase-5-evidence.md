# Phase 5 evidence — Payload, bus, ground segment and terminal

Phase 5 turns a constellation into a satellite: beams and power, eclipse, mass and propellant, gateways, bent-pipe visibility, store-and-forward, and the terminal-facing figures. Four of its eight gates are met at engine level; four are blocked on reference data, recorded under the D79 criterion.

Last updated after `3bffb7b`. `pnpm verify` green at 671 tests plus three expected failures.

## What is built

| Work package | Artifact | Tests |
| --- | --- | --- |
| W5.1 Beams and antennas | `payload/beams.ts`: ground beam diameter, hexagonal cell area, the PRD 1.2 beam factor, aperture from gain, payload power | `payload/beams.test.ts`, 11 |
| W5.2 RF and DC power | Same file: RF power from EIRP and gain, DC power at the PRD's 0.35 solid-state and 0.60 TWT efficiencies | included above |
| W5.3 Eclipse, array, battery | `payload/eclipse.ts`: Kepler period, critical beta, cylindrical-shadow eclipse fraction and duration | `payload/eclipse.test.ts`, 9 |
| W5.4 Mass and propellant | `payload/mass.ts`: D42 chain order, rocket equation, ±30 percent band | `payload/mass.test.ts`, 10 |
| W5.5 Gateway placement | `ground/gateways.ts`: lazy greedy cover and a brute-force optimum for small fixtures | `ground/gateways.test.ts`, 8 |
| W5.6 Bent-pipe visibility | `ground/feeder.ts`: joint visibility of user and gateway by one satellite | `ground/feeder.test.ts`, 4 |
| W5.7 Store-and-forward | `ground/store-forward.ts`: time-stepped queue, storage peak, bit-weighted latency, overflow | `ground/store-forward.test.ts`, 7 |
| W5.8 Terminal figures | `ground/terminal.ts`: geostationary look angles, Doppler, one-way and round-trip delay | `ground/terminal.test.ts`, 13 |
| W5.9 Remaining rules | C06 ocean corridor fixture; the feeder warning now reaches the solve | `solver/conflicts.test.ts`, `solver/solve.test.ts` |

## Gate matrix

| Gate | Status | Evidence or missing artefact |
| --- | --- | --- |
| P5-1 | **Blocked** | The SMAD parametrics table and its worked examples are not in the repository. The chain, the rocket equation and the band are built and tested with the parametrics as inputs |
| P5-2 | **Blocked** | The Orekit shadow comparison needs the named harness, which does not exist here. The cylindrical model is implemented and tested against hand-checked values: about 36 percent at beta zero, none beyond the critical beta |
| P5-3 | **Met at engine level** | `jointFeederVisibility` requires one satellite to see both ends in the same step, and a bent-pipe solve now warns with the measured fraction when it falls below 99.9 percent |
| P5-4 | **Met** | Greedy cover within 1.3 times a brute-force optimum on twenty seeded fixtures, with unreachable demand reported |
| P5-5 | **Met** | An independent one-second simulation agrees on delivered bits within one percent and mean latency within one step, over six scenarios |
| P5-6 | **Blocked** | The closed forms exist and are tested; the ten-city reference values for the 0.1 percent and 0.05 degree comparison are not in the repository |
| P5-7 | **Blocked** | The requirement rows with their PRD 3.8 tags are a table that has not been built |
| P5-8 | **Met** | An ocean corridor with bent-pipe and no gateway fires C06 and switches to store-and-forward; a given gateway leaves the design alone |

## Why four blocked gates still allow a close

D79's criterion: the reason is absent data, the closing condition names the artefact, and the engine side is built and tested so data is the only missing input. Each of P5-1, P5-2, P5-6 and P5-7 meets all three.

| Block | Closes when |
| --- | --- |
| P5-1 | The SMAD parametrics table and its worked examples ship, and the per-step comparison lands within 10 percent |
| P5-2 | The Orekit harness runs the beta sweep and the durations agree within 30 s |
| P5-6 | The ten-city reference values exist, and the closed forms agree within 0.1 percent and 0.05 degrees |
| P5-7 | The requirement table is built with its section 3.8 tags and checked row by row |

## What this phase deliberately did not do

- **No SMAD default.** Payload mass, bus fraction and specific impulse are inputs. A default would be an invented number in the middle of the mass chain.
- **No atmosphere in the feeder check.** P5-3 is a geometry question and is answered geometrically; the link side of it waits on Phase 4's blocked gates.
- **No terminal requirement rows.** The table is a Phase 5 deliverable that needs the PRD tags checked one by one, not generated from memory.

## Findings the tests produced

| Finding | What found it |
| --- | --- |
| Greedy cover could pick a weak candidate and leave a demand point unreached, because the lazy queue refreshed one entry and stopped | The twenty-fixture ratio test against brute force |
| The geostationary azimuth pointed north for a northern target, because the denominator treated the satellite as north of it | The due-south look-angle test |
| A zero range rate produced a negative zero, which compares as a different value from zero | The Doppler zero test |
| Store-and-forward charged a delivery one step late relative to the independent simulation | The one-step latency comparison |
| The store-and-forward peak backlog expectation was one step too high | The hand-worked one-hour gap case |
