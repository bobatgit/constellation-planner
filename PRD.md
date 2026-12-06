# Constellation Planner — Product Requirements and Implementation Plan (PRD)

Version 1.0 · 6 December 2026

Diagrams are Mermaid blocks; they render on GitHub, GitLab and most Markdown editors. Formulas are LaTeX code blocks.

## 1. Overview, goals and scope

Constellation Planner turns a coverage map, a coverage rule, an orbit choice and a communications requirement into a sized satellite constellation in under a second, then confirms that answer with an orbit simulation in the background.

| Item | Decision |
| --- | --- |
| Purpose | Size a full constellation design: layout, payload, satellite bus, ground segment and end-user terminal |
| Users | Space systems engineers; business, pre-sales and investors; hobbyists and amateur radio operators |
| V1 | Browser app hosted on your own server. All maths runs in the browser; the server serves the app and the zoom 0–12 map, relays AI calls and expands short map links. Engine in TypeScript |
| V2 | Tauri desktop app, fully offline, engine ported to Rust. Replaces V1 when it ships (spec only, section 16) |
| Accuracy model | Tier 1 instant estimate (formulas + bundled tables), then Tier 2 background simulation check |
| Storage | Browser storage plus a portable project file (`.cplan`). No accounts |
| AI | Optional. Any provider through a plug-in. Never needed to get a result |

### Problem

Sizing a constellation for a communications need usually takes specialist tools and an expert, which puts early trade studies out of reach for business users and hobbyists and slows engineers down. Constellation Planner gives a credible first design in minutes, shows every assumption, and publishes its maths as open source so anyone can check how each number was reached.

### Goals and success measures

| Goal | Measure | V1 target |
| --- | --- | --- |
| Accurate | Agreement with reference tools (Orekit, GMAT, ITU-R validation data) on the published golden scenarios in section 15 | Every golden scenario within the section 13.2 tolerances; comparison reports published in the repo |
| Verifiable | Every displayed output traceable to its formula, inputs, assumptions and reference | 100% of outputs have an "Explain" view (test P9-8) |
| Easy to use | UI/UX defects reported through the in-app feedback button | No open high-severity UI/UX issues at any release; every feedback issue triaged before the next release (test P9-4) |

Non-goals: replacing high-fidelity mission analysis tools, cost estimates, and handling confidential or export-controlled data.

### Users and their goals

| User | Wants to | So that | Proven by |
| --- | --- | --- | --- |
| Space systems engineer | Size a constellation from coverage, coverage rule and link needs | A credible starting design for a trade study exists in minutes | P3-6, P9-3 |
| Space systems engineer | See the formula and assumptions behind every number | The result can be trusted or challenged | Explain view, P2-1, P9-8 |
| Space systems engineer | Export orbits to STK, GMAT or Orekit | Work continues in high-fidelity tools | P8-1, P8-2 |
| Business / pre-sales | Show a client live what a coverage need implies | Feasibility is discussed in the meeting, not weeks later | P9-3 (business journey) |
| Business / pre-sales | Hand over a plain-language PDF and a Google Earth view | The client can review it afterwards | P8-3 to P8-7 |
| Hobbyist | Plan a small amateur-band constellation | They learn what coverage a few small satellites give | Hobbyist mode, P9-3 |
| Any user | Paste a location found in Google Maps or another tool | Nothing has to be redrawn | P1-9, P1-11 |
| Any user | Describe the need in plain language | Every parameter need not be known up front | P7-3 |

### Key journeys

1. Engineer: blank project → draw a region → continuous coverage with 2 satellites in view → Ka-band, 500 Mbps per terminal → compare the trade-off set → lock a layout → Tier 2 verifies → export OEM and PDF.
2. Business user in a client meeting: pick a country → contact every 30 min → Auto orbit → read the recommended design and decision card → export Static KMZ and a Business-mode PDF.
3. Hobbyist: paste three coordinates → UHF amateur preset → contact every 60 min → small-satellite design → open the Animated KMZ in Google Earth Pro.

### Project context

| Item | Decision |
| --- | --- |
| Use | Internal, in client-facing meetings, and published as open source |
| Licence | Code under GPL-3.0. Bundled data keeps its own licences (OpenStreetMap ODbL, GeoNames CC BY 4.0, Natural Earth public domain), listed in a NOTICE file |
| Repository | Public. Large generated data (map file, place index) is not committed; scripts rebuild it. ITU-R maps are cleared for redistribution and committed to the repo |
| Dependencies | Must be GPL-3.0-compatible (MIT, BSD and Apache-2.0 are) |
| Team | One developer working with an AI coding assistant |
| Schedule | No fixed dates; phases run in order, each ending at its gate (section 14) |
| Access | Anyone on your network, no sign-in; never exposed to the public internet |
| Load | Up to 50 people at once |
| Data | Public or illustrative design data only |
| Feedback | In-app button opens a pre-filled GitHub issue |
| Updates | By hand on tagged releases, with a changelog |

### In scope

| Area | Included |
| --- | --- |
| Orbits | LEO (including polar and sun-synchronous), MEO, GEO, or Auto (the app chooses) |
| Coverage input | Points with radius, polygons, named regions (countries, admin areas), routes/corridors with a width |
| Coverage rules | Continuous with at least N satellites in view; windows defined by maximum gap and minimum contact time |
| Link types | Bent-pipe via gateways; direct-to-device; store-and-forward |
| Outputs | Layout, coverage statistics, link budget, capacity trade-offs, payload, satellite mass and power, gateways, end-user device requirements |
| Exports | PDF report, CSV tables, TLE, CCSDS OEM, Static KMZ, Animated KMZ (Google Earth Pro only) |

### Out of scope (V1 and V2)

Cost and launch estimates, inter-satellite links, HEO orbits (Molniya, Tundra), user accounts and team sharing, and ITU filing preparation. Trade-offs compare satellite count, total mass, link margin and latency instead of cost.

## 2. Inputs

Every input has a unit, a valid range and a default. A value the app filled in shows an "Assumed" badge until the user confirms or edits it. "Level" is the readiness level (section 5.2) at which the input starts to matter.

### 2.1 Coverage

| Input | Unit / type | Range | Default | Level |
| --- | --- | --- | --- | --- |
| Targets | Point + radius, polygon, region, corridor | 1–500 targets | None (required) | R0 |
| Point radius | km | 0–2,000 | 0 (a single site) | R0 |
| Polygon | Drawn vertices or imported | ≤ 2,000 vertices | — | R0 |
| Region | Country or admin-1 area from bundled boundaries | — | — | R0 |
| Corridor | Polyline + width (km) | width 1–2,000 | 100 km | R0 |
| Target priority | Must / Should | — | Must | R1 |
| Per-target demand | Users or throughput | ≥ 0 | Total split evenly | R3 |
| Minimum elevation angle (ε\_min) | deg | 0–60 | By band and terminal class (section 7) | R1 |

Targets are drawn on the OpenStreetMap map, imported (GeoJSON, KML/KMZ, CSV of lat/lon/radius/name), found by the built-in place search, pasted from other map services (section 9.2), or set by the AI from text.

### 2.2 Coverage type

| Mode | Parameters | Default |
| --- | --- | --- |
| Continuous | At least N satellites in view at every target point, all the time (N = 1–6) | N = 1 |
| Windows | Maximum gap: presets 10, 20, 30, 60, 120 min or custom. Minimum contact time per pass (min) | 30 min gap, 2 min contact |
| Contact-time helper | Minimum contact = data per contact ÷ link throughput + 30 s acquisition | Off |

### 2.3 Orbit

| Input | Options / range | Default |
| --- | --- | --- |
| Orbit class | Auto, LEO, MEO, GEO | Auto |
| Altitude | LEO 300–2,000 km; MEO 2,000–35,000 km; GEO fixed at 35,786 km | Solver picks |
| Inclination | 0–180° or a sun-synchronous toggle | Solver picks |
| Constellation family | Auto, Walker Delta, Walker Star (polar), equatorial ring, GEO slots | Auto |
| Design life | years | LEO 5, MEO 12, GEO 15 |

### 2.4 Communications

| Input | Unit | Range | Default | Level |
| --- | --- | --- | --- | --- |
| Base frequency (downlink centre) | MHz / GHz | 100 MHz–75 GHz | None (required for link sizing) | R2 |
| Uplink frequency | MHz / GHz | Same | Paired from band table | R2 |
| Channel width | MHz | 0.01–3,000 | Band preset | R2 |
| Throughput needed | kbps–Gbps | > 0 | None | R2 |
| Throughput basis | Per terminal / per point / total | — | Per terminal | R2 |
| Number of users | count | ≥ 1 | None (enables capacity trade-offs) | R3 |
| Peak activity factor | % of users active at once | 1–100 | 20% | R3 |
| Link type | Bent-pipe, direct-to-device, store-and-forward | — | Bent-pipe | R2 |
| Link availability | % of time | 90–99.99 | 99.5 | R2 |
| Store-and-forward data | MB per terminal per day | ≥ 0 | None | R3 |
| Store-and-forward max delivery latency | min | 1–1,440 | 90 | R3 |
| Polarisation | RHCP, LHCP, linear | — | Band default | R2 |

### 2.5 End-user terminal

| Input | Options | Default |
| --- | --- | --- |
| Terminal class | Handheld (direct-to-device), IoT module, portable flat panel, fixed flat panel, VSAT dish 0.6–1.2 m | From link type and band |
| Overrides | Antenna gain or diameter, transmit power, G/T, noise figure, maximum EIRP | From class preset |
| Mobility | Fixed, land mobile, maritime, aeronautical | Fixed |

### 2.6 Ground segment

| Input | Options | Default |
| --- | --- | --- |
| Gateway candidates | Auto (land grid) or user-placed points | Auto |
| Fixed gateways | User-placed, always used | None |
| Gateway exclusion areas | Polygons where gateways may not go | None |
| Gateway antenna class | Diameter per band | Band preset |

### 2.7 Decision settings

| Input | Options | Default |
| --- | --- | --- |
| Priority ranking | Drag to reorder (section 5.3) | Built-in order |
| Objective weights | Satellites, mass, link margin, latency | Equal |
| Audience mode | Engineer, Business, Hobbyist | Engineer |

## 3. Outputs

Each solution is a full design sheet: layout, coverage proof, link budget, capacity, payload, satellite bus, ground segment and terminal rules. It carries an "Estimated" badge until Tier 2 verifies it.

### 3.1 Constellation layout

| Output | Unit |
| --- | --- |
| Orbit class, altitude, inclination | km, deg |
| Pattern in Walker notation (total / planes / phasing) | T/P/F |
| Planes × satellites per plane, total satellites, suggested in-orbit spares | count |
| RAAN spacing, in-plane spacing, inter-plane phase offset | deg |
| Orbital period | min |
| Binding constraint: coverage, capacity, link or regulatory | label |

### 3.2 Coverage performance (per target and overall)

| Output | Unit |
| --- | --- |
| Time covered | % |
| Satellites in view: min / mean / max | count |
| Gap: max / mean / 95th percentile | min |
| Contact duration: min / mean; contacts per day | min, count |
| Worst-covered location | lat, lon |
| Store-and-forward delivery latency: median / 95th percentile / max | min |
| Map layers: satellites-in-view heatmap, max-gap heatmap, uncovered areas | — |

### 3.3 Link budget (forward and return, each hop)

EIRP, free-space loss, gas / rain / cloud / scintillation loss at the availability target, pointing and polarisation loss, G/T, C/N0, Es/N0, chosen modulation and coding (MODCOD), margin, and a Shannon-limit check. Shown for the worst case (minimum elevation, beam edge) and the typical case (zenith).

### 3.4 Capacity and trade-offs

| Output | Notes |
| --- | --- |
| Solve-for result | Any one of: per-user rate, users supported, total bandwidth, satellites, from the others |
| Spectral efficiency | bit/s/Hz from the chosen MODCOD |
| Capacity per beam, per satellite, over the service region | Mbps / Gbps |
| Concurrent users supported | count |
| Trade-off curves | Users vs per-user rate at fixed bandwidth; bandwidth vs users at fixed rate; satellites vs bandwidth |

### 3.5 Payload

Beams per satellite, beam diameter on the ground, antenna aperture or array size, RF power per beam, total RF and DC power, feeder-link bandwidth, onboard storage (store-and-forward).

### 3.6 Satellite mass and power budget

| Budget | Outputs |
| --- | --- |
| Power | Payload DC power, bus power, end-of-life solar array power and area, battery capacity (Wh) and depth of discharge, worst-case eclipse duration |
| Mass | Payload, bus subsystems, propellant (drag make-up, station-keeping, end-of-life disposal), dry and wet mass, mass class |
| Uncertainty | ±30% band shown on every mass and power figure |

### 3.7 Ground segment

Gateway count and map locations, antennas per gateway (satellites tracked at once), feeder capacity per gateway, site-diversity pairs for Ka/V-band rain, and for store-and-forward a gateway contact schedule.

### 3.8 End-user device requirements

One table per terminal class. "Critical" rows are what the device must meet for the link to close; "Recommended" rows improve performance or compliance.

| Requirement | Class | Output |
| --- | --- | --- |
| Frequency range, channel bandwidth, polarisation | Critical | MHz, type |
| Minimum G/T (receive) | Critical | dB/K |
| Minimum EIRP (transmit) and transmit power for the chosen antenna | Critical | dBW, W |
| Antenna type, minimum gain or diameter, beamwidth | Critical | dBi, m, deg |
| Pointing envelope: elevation ε\_min–90° and azimuth range; for GEO, fixed look angles per target | Critical | deg |
| Tracking: needed or not, maximum slew rate, handover interval | Critical for LEO/MEO | deg/s, min |
| Doppler shift range and rate to pre-compensate | Critical for LEO direct-to-device and IoT | kHz, Hz/s |
| Supported modulation and coding | Critical | MODCOD list |
| Pointing accuracy | Recommended | deg (target ≤ 0.5 dB loss) |
| One-way delay min/max, timing advance | Recommended | ms |
| Clear sky view above ε\_min | Recommended | mask, deg |
| Power draw estimate | Recommended | W |
| Data buffer for store-and-forward | Recommended | MB |
| Off-axis EIRP density limits; RF exposure limits for handhelds | Warning | rule reference |

### 3.9 Trade-off set, overrides and guidance

Three to five candidate designs side by side, one marked recommended (section 5.5). Every override lists the input that gave way, why, and the alternative (section 5.3). Guidance cards suggest the next best change (section 6).

## 4. Calculation engine

The engine runs in three tiers: bundled tables, a closed-form estimate in under 200 ms, and a time-stepped simulation check in under 10 s. It is pure TypeScript with no DOM access, so V2 can port it to Rust function by function.

### 4.1 Tiers

| Tier | What it does | Speed target | Where it runs |
| --- | --- | --- | --- |
| 0 | Precomputed tables (section 7), loaded once and kept in memory | Load ≤ 1 s | Worker memory, cached in browser storage |
| 1 | Closed-form geometry, Walker atlas lookup, link budget, capacity, payload and bus sizing | Full solve ≤ 200 ms; single-input update ≤ 50 ms | One Web Worker |
| 2 | J2 propagation of every satellite plus visibility over an evaluation grid; coverage statistics | ≤ 10 s for 500 satellites × 2,000 grid points × 24 h at 30 s steps | Worker pool (CPU cores − 1) |

### 4.2 Constants

WGS-84: R\_E = 6,378.137 km, flattening 1/298.257223563. μ = 398,600.4418 km³/s². J2 = 1.08263 × 10⁻³. Earth rotation ω\_E = 7.2921159 × 10⁻⁵ rad/s. c = 299,792.458 km/s. Boltzmann constant = −228.6 dBW/K/Hz.

### 4.3 Coverage geometry

For altitude h and minimum elevation ε, the nadir angle η, Earth central half-angle λ and slant range d are:

```latex
\eta = \arcsin\left(\frac{R_E\cos\varepsilon}{R_E+h}\right), \qquad \lambda = 90^\circ - \varepsilon - \eta
```

```latex
d = R_E\left[\sqrt{\left(\frac{R_E+h}{R_E}\right)^2-\cos^2\varepsilon}\;-\;\sin\varepsilon\right]
```

Footprint area is 2πR\_E²(1 − cos λ). Orbital period is 2π√(a³/μ) with a = R\_E + h.

### 4.4 Sizing methods (Tier 1)

| Family | Method | Typical use |
| --- | --- | --- |
| Walker Star (polar) | Streets of coverage (Adams–Rider): street half-width c from cos c = cos λ / cos(π/s); planes p from (p − 1)(λ + c) + 2c ≥ π | Global or high-latitude continuous coverage |
| Walker Delta | Walker atlas lookup (section 7): smallest T whose required λ for the target latitude band and N-fold level is ≤ the available λ | Mid-latitude bands |
| Equatorial ring | s = ⌈π / arccos(cos λ / cos φ\_max)⌉ satellites, valid when λ > φ\_max | Low-latitude bands |
| GEO slots | A slot serves a point when cos φ · cos Δlon ≥ cos λ\_GEO; greedy slot placement over target longitudes; N-fold means N distinct slots in view | GEO |
| Capacity-driven | N\_cap = peak demand ÷ (capacity per satellite × fraction of satellites over the region) | Broadband, many users |
| Windows | Lower bound from mean coverage fraction f ≥ t\_contact / (t\_contact + max gap), then a fast Tier 2 search over planes and satellites per plane | Revisit missions |

The design size is max(N\_coverage, N\_capacity) plus spares. The fraction of time a satellite at inclination i spends over latitude φ comes from the latitude dwell density:

```latex
p(\phi) = \frac{\cos\phi}{\pi\sqrt{\sin^2 i - \sin^2\phi}}, \qquad |\phi| < i
```

### 4.5 Propagator (Tier 2)

Circular orbits with J2 secular drift, in closed form, so no numerical integration is needed:

```latex
\dot\Omega = -\tfrac{3}{2}\,n J_2\left(\tfrac{R_E}{a}\right)^2\cos i, \qquad \dot u = n\left[1+\tfrac{3}{2}J_2\left(\tfrac{R_E}{a}\right)^2\left(4\cos^2 i-1\right)\right]
```

Positions go from ECI to ECEF through GMST. Ground points use WGS-84 positions and exact elevation angles. Speed comes from typed-array loops and spatial hashing, so each grid point only tests satellites whose sub-point lies within λ plus a margin. Time step = min(30 s, minimum contact time ÷ 8). Default span is 24 h, up to 72 h in windows mode.

### 4.6 Evaluation grid

A Fibonacci lattice (near equal-area) clipped to the targets, with spacing min(λ/3, 100 km). Zero-radius points stay single points; circles add 8 rim points; corridors become buffered polygons. The grid is capped at 5,000 points; above that it coarsens and warns.

### 4.7 Link budget

```latex
L_{fs} = 20\log_{10}\!\left(\frac{4\pi d f}{c}\right), \qquad \frac{C}{N_0} = \mathrm{EIRP} - L_{fs} - L_{atm} - L_{pol} - L_{point} + \frac{G}{T} + 228.6
```

```latex
\left(\frac{C}{N}\right)_{tot}^{-1} = \left(\frac{C}{N}\right)_{up}^{-1} + \left(\frac{C}{N}\right)_{down}^{-1} + \left(\frac{C}{I}\right)^{-1}
```

Symbol rate = channel width ÷ (1 + roll-off). Throughput = symbol rate × MODCOD efficiency. Antenna gain = η\_a(πDf/c)²; beamwidth ≈ 70c/(fD) degrees; pointing loss = 12(θ\_err/θ\_3dB)² dB. Every link is checked against the Shannon limit R ≤ B log₂(1 + SNR). Atmospheric losses use ITU-R P.618 (rain, scintillation), P.676 (gases), P.840 (cloud), P.837 (rain rate), P.838 (specific attenuation), P.839 (rain height) and P.453/P.836 (refractivity, water vapour), evaluated per target location.

### 4.8 Capacity model

| Quantity | Relation |
| --- | --- |
| Active users | U\_active = users × activity factor |
| Peak demand | D = U\_active × per-user rate (or sum of per-point demand, or the total) |
| Capacity per beam | C\_beam = (total bandwidth ÷ reuse factor K) × spectral efficiency |
| Capacity per satellite | C\_sat = min(beams × C\_beam, power-limited capacity) |
| Capacity over region | C\_region = C\_sat × mean satellites over the region (LEO/MEO) or C\_sat (GEO) |

Any one of users, per-user rate, total bandwidth or satellite count can be solved from the others. Spectral efficiency depends on the link budget, which depends on bandwidth, so the solver iterates to a fixed point (≤ 5 iterations).

### 4.9 Payload and satellite sizing

| Item | Method |
| --- | --- |
| Beam size | Ground beam diameter ≈ d × θ\_3dB (rad) |
| Beam count | 1.2 × served area within the footprint ÷ beam area (hexagonal packing) |
| RF power | P\_RF = EIRP − G\_tx (dBW); DC power = P\_RF ÷ amplifier efficiency (SSPA 0.35, TWTA 0.60 defaults) |
| Eclipse | Worst case (β = 0): T\_e = (T/π) arccos(√(h² + 2R\_E h) / (R\_E + h)) |
| Solar array | P\_SA = (P\_e T\_e / X\_e + P\_d T\_d / X\_d) / T\_d, with X\_e = 0.65 and X\_d = 0.85 (direct energy transfer) |
| Battery | Capacity = P\_e T\_e ÷ (depth of discharge × efficiency); depth of discharge from cycle-life table (LEO 20–30%, GEO 60–70%) |
| Mass | Payload mass from aperture and power; bus mass from payload fraction by satellite class; propellant from the rocket equation with a ΔV budget (drag make-up from the density table, station-keeping, disposal) |

## 5. Solver, readiness and conflict logic

The solver runs on its own whenever the inputs reach readiness level R1, applies a ranked set of conflict rules, and returns 3–5 trade-off designs with one recommended. There is no Compute button.

### 5.1 Pipeline

```mermaid
flowchart LR
  A["Input changes<br/>debounced 150 ms"] --> B["Check readiness<br/>levels R0–R3"]
  B --> C{"Ready (R1+)?"}
  C -- no --> D["Ask for next input<br/>biggest effect first"]
  D -- user adds input --> A
  C -- yes --> E["Resolve conflicts<br/>apply defaults"]
  E --> F["Tier 1 solve<br/>3–5 designs"]
  F --> G["Show results<br/>badge: Estimated"]
  G --> H["Tier 2 check<br/>simulation, ≤ 10 s"]
  H --> I{"Matches?"}
  I -- yes --> J["Badge: Verified"]
  I -- no --> K["Show difference<br/>one-click fix"]
```

A Tier 2 mismatch never changes the design silently: the user sees the difference and applies the fix, which re-enters as an input change.

A new edit cancels any running solve. Edits are debounced by 150 ms.

### 5.2 Readiness levels

| Level | Needs | The app produces |
| --- | --- | --- |
| R0 | At least one target | Orbit-class suggestions from target latitudes; coverage geometry preview |
| R1 | + coverage type (or its default) + orbit class or Auto | Layout, coverage statistics, trade-off set |
| R2 | + frequency + channel width or throughput + terminal class | Link budget, capacity, payload, end-user device requirements |
| R3 | + users or demand + link-type details (gateways, availability, store-and-forward data) | Full design: gateways, mass and power, store-and-forward latency and storage |

The readiness meter names the missing input that would change the result most, using Tier 1 sensitivities.

### 5.3 Conflict ranking

When two inputs cannot both be met, the lower-ranked one gives way by the smallest change that makes the design feasible again.

| Rank | Category | User can reorder |
| --- | --- | --- |
| 0 | Physics and hard limits: visibility geometry, Shannon limit, link closure at the terminal's maximum power | No |
| 1 | Must-cover targets | Yes |
| 2 | Coverage type (N in view, max gap, min contact) | Yes |
| 3 | Throughput and user count | Yes |
| 4 | Terminal class limits | Yes |
| 5 | Orbit class and altitude preference | Yes |
| 6 | Frequency and channel width preference | Yes |
| 7 | Should-cover targets | Yes |

Rules that apply on top of the ranking:

- Physics is never relaxed.
- A specific number beats a category: an altitude of 3,000 km reclassifies "LEO" to MEO.
- Each override records the input that gave way, its old and new value, the reason, and the alternative (keep this input and relax another).
- "Prefer my input" moves that input above the one that beat it and re-solves.

### 5.4 Conflict rule catalogue

| ID | Trigger | Default resolution | Alternative offered |
| --- | --- | --- | --- |
| C01 | GEO chosen; some targets are beyond GEO visibility at ε\_min | Orbit preference gives way: Auto picks LEO polar or MEO | Lower ε\_min, or mark those targets Should |
| C02 | GEO chosen with windows coverage | No change; note that GEO is always continuous and LEO may need far fewer satellites | Switch to LEO |
| C03 | Throughput above the channel's Shannon limit at the best achievable SNR | Channel width grows to the minimum that fits | Lower throughput, or several channels |
| C04 | Channel width larger than the band allocation | Channel clamps to the allocation; warning | Change band |
| C05 | Direct-to-device on GEO/MEO with a handheld; link does not close | Orbit gives way: LEO | Larger terminal, or larger satellite antenna (shown as payload growth) |
| C06 | Bent-pipe target with no gateway site inside any footprint (open ocean) | Link type for that target becomes store-and-forward | User-placed gateway (island, platform, ship); note that inter-satellite links are out of scope |
| C07 | Ka/V-band, low ε\_min and high availability in a heavy-rain zone push rain margin above 15 dB | Lower-ranked of ε\_min or availability gives way | Change band |
| C08 | Minimum contact time longer than the longest pass at the chosen altitude | Altitude rises | Shorter contact time |
| C09 | Sun-synchronous toggle conflicts with a typed inclination | Inclination set by the sun-synchronous condition | Turn the toggle off |
| C10 | Altitude outside the chosen orbit class range | Orbit class follows the altitude | — |
| C11 | Throughput basis per point, but no per-point demand given | Total split evenly across points (Assumed) | Enter demand per point |
| C12 | Altitude in the inner radiation belt (about 1,000–6,000 km) | Warning only | Move altitude |
| C13 | Design exceeds 10,000 satellites | Warning; capacity drivers shown | Relax the binding input |

### 5.5 Candidates and the trade-off set

| Step | Rule |
| --- | --- |
| Altitudes | LEO 300–2,000 km in 25 km steps; MEO 5,000–25,000 km in 500 km steps; GEO |
| Inclinations | Derived from target latitudes (≥ φ\_max − λ), polar 86–90°, sun-synchronous, atlas set |
| Families | Those in section 4.4 allowed by the orbit choice |
| Objectives | Total satellites, total wet mass, worst-case link margin, maximum latency |
| Filter | Keep non-dominated candidates (Pareto set) |
| Selection | 3–5 spread across the set (crowding distance) |
| Recommended | Highest weighted score using the objective weights (default equal) |
| Budget | ≤ 5,000 candidates per solve at ≤ 20 µs each |

Each candidate shows its binding constraint and one line on why it is in the set.

### 5.6 Manual edits

The user can lock any layout field (planes, satellites per plane, altitude, inclination). The solver keeps locked fields fixed, re-sizes the rest, and Tier 2 re-verifies.

## 6. Guidance and decision support

A rule-based advisor turns solver state into at most five short suggestions, each with an "Apply" button whose effect the engine computes before it is shown. Guidance needs no AI.

### 6.1 Sources of guidance

| Source | What it gives |
| --- | --- |
| Sensitivity | Finite differences on Tier 1 for each input; the input with the biggest effect on satellite count, mass or margin becomes the "biggest lever" card |
| Readiness | The next input to add and what it unlocks |
| Binding constraint | Whether coverage, capacity, link or regulation is driving size, and the cheapest way to relax it |
| Verification | Where Tier 2 disagrees with Tier 1, with a fix |
| Rule catalogue | Domain tips (section 6.2) |
| Decision cards | When two trade-off designs differ in a way that needs a judgement, a plain-language A-or-B card |

Each card is tagged Info, Suggestion, Warning or Override, and ranked by size of effect.

### 6.2 Advisor rule catalogue

| ID | Trigger | Suggestion | Apply action |
| --- | --- | --- | --- |
| G01 | Target latitude above inclination + λ | Raise inclination to ≥ φ\_max − λ | Set inclination |
| G02 | Ka-band at ≥ 99.9% availability where the 0.01% rain rate exceeds 50 mm/h | Compare 99.5% availability or Ku-band; show both margins | Set availability or band |
| G03 | Altitude in a high-debris band (from the debris density table) | Show disposal ΔV and alternative altitudes | Set altitude |
| G04 | Bent-pipe needs many gateways because targets are over ocean | Compare store-and-forward for ocean targets | Set link type per target |
| G05 | Windows mode met with fewer planes at a higher altitude | Show the smaller design | Lock that layout |
| G06 | Direct-to-device uplink is the binding link (handset power cap) | Larger satellite receive antenna or lower uplink rate | Set rate or show payload growth |
| G07 | Design is capacity-limited | Compare more spectrum against more satellites | Set bandwidth |
| G08 | LEO/MEO terminal needs tracking | Explain tracking antenna cost and complexity (Business mode) | None (info) |
| G09 | Walker Delta beats Walker Star for the latitude band | Show the Delta alternative | Set family |
| G10 | Throughput basis is "total" but users are given | Offer the per-user view of the same demand | Switch basis |

### 6.3 Audience modes

| Mode | Changes |
| --- | --- |
| Engineer | Full link budget lines, formulas on hover, all statistics |
| Business | Plain-language summary first, fewer numbers, decision cards prominent |
| Hobbyist | Amateur-satellite band presets (VHF 144–146 MHz, UHF 435–438 MHz); notes that amateur operation needs a licence and forbids encrypted traffic; small-satellite mass classes |

## 7. Hard-coded tables and bundled data

All reference data that is slow to compute ships as versioned, compressed binary tables made offline by generator scripts in the repo. The browser never builds them at runtime; it loads each one lazily when a feature first needs it.

| Table | Content | Resolution | Size (gzip, est.) | Source / generator |
| --- | --- | --- | --- | --- |
| Constants | WGS-84, μ, J2, c, Boltzmann | — | < 1 KB | Standards |
| Walker atlas | Required λ for N-fold coverage per latitude bin, for the best (P, F) at each total T | T 1–300; inclination 30–90° in 5° steps plus sun-synchronous; 5° latitude bins; N 1–4; top patterns per latitude ceiling | 3–6 MB | Offline brute-force simulation, checked against published Walker and Ballard results |
| Streets-of-coverage cache | Planes and satellites per plane by λ and N | λ 1–60° in 0.1° steps | < 100 KB | Adams–Rider closed form |
| GEO visibility | Maximum visible longitude offset by latitude and ε | 0.5° latitude, 1° ε | < 50 KB | Closed form |
| ITU-R P.837 rain rate | 0.01% rain rate, mm/h | 0.5° (downsampled from ITU 0.125°) | \~0.5 MB | ITU-R digital maps |
| ITU-R P.839 rain height | km | 1.5° (native) | < 50 KB | ITU-R |
| ITU-R P.840 cloud liquid water | kg/m² at several exceedance levels | 0.5° | \~2 MB | ITU-R |
| ITU-R P.836, P.453, P.1510 | Water vapour, wet refractivity, surface temperature | 0.5–1.125° | \~2 MB | ITU-R |
| ITU-R P.838 and P.676 coefficients | Specific-attenuation k, α; gas model coefficients | By frequency and polarisation | < 20 KB | ITU-R |
| MODCOD table | DVB-S2X MODCODs (required Es/N0, efficiency); NR-NTN, LTE-M and NB-IoT efficiency curves for direct-to-device | \~120 rows | < 10 KB | ETSI EN 302 307-2; 3GPP |
| Band plan | ITU Radio Regulations Article 5 satellite allocations by region (FSS, MSS, BSS, amateur-satellite and others), up/down pairs, typical channel widths, Article 21 PFD limits, Article 22 EPFD flags | Per band segment | < 200 KB | ITU Radio Regulations (simplified) |
| Terminal presets | Per class: gain, transmit power, G/T, noise figure, maximum EIRP, tracking | \~12 classes | < 5 KB | 3GPP TR 38.821 reference terminals, vendor datasheets |
| Gateway presets | Antenna diameter, G/T, EIRP, satellites tracked at once, per band | \~10 rows | < 5 KB | Vendor datasheets |
| Atmospheric density | Density vs altitude at solar minimum, mean and maximum | 200–2,000 km in 10 km steps | < 20 KB | NRLMSIS run offline |
| Debris density | Tracked-object spatial density by altitude, with snapshot date | 25 km bins | < 10 KB | Public catalogue snapshot |
| Mass and power parametrics | Payload kg/W and kg/m², bus mass fraction by class, battery Wh/kg, solar W/m², depth of discharge vs cycles, array degradation | \~60 rows | < 10 KB | SMAD (Space Mission Engineering) |
| Boundaries | Countries and admin-1 areas, with names | Natural Earth 1:10m and 1:50m | 5–10 MB, lazy | Natural Earth (public domain) |
| Land mask | Land/sea for gateway candidates | 0.25° | \~0.5 MB | Natural Earth |
| Base map | Whole-world vector map in the OpenMapTiles layout, one PMTiles file, served from your server | Zoom 0–12 | 10–20 GB uncompressed file (estimate; measure after cutting) | OpenFreeMap weekly planet download, cut to zoom 12 |
| Map style, fonts, icons | Map style, label fonts for every writing system (local + English labels), icon sprites | — | To be measured | OpenFreeMap assets, served from your server |
| Place names | GeoNames places with population ≥ 1,000 in every available language, plus country and region names; full-text search index | 170,391 places | 8.0 MB gzip source (measured); index size to be measured | GeoNames (CC BY 4.0) |

Every table has an id, version, source reference, generator commit hash and checksum. A checksum mismatch stops the load. The project file records which table versions produced its results.

## 8. AI assistant

AI is an optional layer on top of the engine. It reads the project, calls engine tools and proposes changes. It never shows a number the engine did not compute.

### 8.1 Provider plug-in

```ts
interface LlmProvider {
  id: string;
  label: string;
  capabilities: { tools: boolean; streaming: boolean; jsonSchema: boolean; maxContext: number };
  listModels(): Promise<ModelInfo[]>;
  chat(req: ChatRequest, signal: AbortSignal): AsyncIterable<ChatEvent>;
}
```

| Item | Specification |
| --- | --- |
| V1 adapters | Anthropic (Claude), OpenAI, Google Gemini, and any OpenAI-compatible endpoint (covers local servers such as Ollama, LM Studio, vLLM) |
| Keys | Each user brings their own key; it passes through the relay on your server and is never stored there. Held in memory for the session; optional "remember on this device" with a warning. V2 uses the OS keychain |
| Relay | Stateless V1 relay: routes to providers, handles CORS, rate-limits; stores nothing and never logs request bodies or keys |
| Model choice | User picks a model per role; providers without tool calling fall back to JSON-schema output |
| Offline or no key | AI panel shows as unavailable with the reason; every core feature still works |

### 8.2 Roles

| Role | Input | Output | Engine check |
| --- | --- | --- | --- |
| Plain-language input | Free text, e.g. "cover the North Sea rigs every 20 minutes in Ku-band" | A schema-validated input patch plus geocoded targets | Shown as a diff; user accepts field by field |
| Improvement suggestions | Design, trade-off set, sensitivities | Up to 3 proposed changes | Each proposal is run through the engine; only real improvements are shown, with engine-computed deltas |
| Challenge the design | Full design | Severity-ranked risks across a fixed checklist | Any number cited must reference an engine field |
| Explain results | Design + audience mode | Narrative of ≤ 400 words; reused in the PDF report | Numbers inserted from engine fields by template tokens |

Challenge checklist: coverage edge cases; single points of failure (gateway concentration, loss of a plane); link margin realism (rain, interference); spectrum and regulatory exposure (allocations, EPFD, filing lead times); debris and disposal compliance; terminal feasibility (power, tracking, size); capacity headroom at peak; latency for the use case; radiation environment; deployment phasing.

### 8.3 Tools exposed to the model

| Tool | Purpose | Side effects |
| --- | --- | --- |
| get\_project | Inputs, results, overrides, warnings | None |
| run\_solver(patch) | Evaluate hypothetical inputs in a sandbox | None |
| evaluate\_layout(layout) | Tier 1, optionally Tier 2, for a given layout | None |
| link\_budget(params) | One link budget | None |
| geocode(query) | Place name to coordinates or polygon | None |
| propose\_patch(patch, rationale) | Queue a change | Applied only if the user accepts |

### 8.4 Guardrails

| Risk | Control |
| --- | --- |
| Invented numbers | The model writes field tokens (e.g. `{{layout.totalSatellites}}`); the UI fills them from engine results. Any free-typed number is checked against tool results (±1%) and flagged if unmatched |
| Malformed output | Zod validation of every structured output; one retry with the error; then a clear failure message |
| Data sharing | A "What's shared" drawer shows the exact payload; consent asked once per provider |
| Prompt injection | Imported names and descriptions (KML, GeoJSON, CSV) are passed as quoted data; they cannot trigger tools or patches |
| Cost | Input token cap per request (default 20k), visible cancel button |
| Quality drift | 40-prompt eval set per role: recorded-response mocks in CI, live providers nightly |

## 9. User interface

One screen: inputs on the left, the map or globe in the centre, results on the right. Every change re-solves live; results show "Estimated", then "Verified".

### 9.1 Layout

| Region | Contents |
| --- | --- |
| Top bar | Project name, readiness meter (R0–R3), audience mode, save, export, AI toggle |
| Left panel | Sections: Coverage targets, Coverage type, Orbit, Communications, Terminal, Ground segment, Priorities |
| Centre | 2D OpenStreetMap map (MapLibre GL) or 3D globe (CesiumJS); time scrubber along the bottom |
| Right panel | Recommended design card, trade-off table, tabs: Coverage, Link, Capacity, Payload and bus, Gateways, Terminal, Warnings, AI |

### 9.2 Map tools

| Tool | Behaviour |
| --- | --- |
| Point + radius | Click to place; drag the handle or type the radius |
| Polygon | Click vertices; closes on the first vertex; vertices editable |
| Region picker | Search and pick a country or admin-1 area; inserts its boundary |
| Corridor | Click polyline vertices; drag the width handle or type a width |
| Place search | Built-in search over towns of ≥ 1,000 people, regions and countries in every available language (e.g. München, Munich, 慕尼黑); type-ahead; ignores accents and case; works without internet. No online geocoder |
| Paste location | Paste coordinates (decimal or degrees-minutes-seconds), map links (Google Maps, Apple Maps, OpenStreetMap, Bing), Plus Codes or MGRS/UTM grid references; short links (maps.app.goo.gl, goo.gl/maps) are expanded by your server. Offers "add as target" |
| Import | GeoJSON, KML/KMZ, CSV (lat, lon, radius, name) |
| Target table | Editable list: name, type, lat/lon, radius or width, priority, demand. Every target can be created and edited here without a mouse |

Map layers: targets, coverage heatmap (satellites in view, max gap, % time covered), footprints at the scrubber time, ground tracks, gateways and feeder links, GEO look-angle arrows, uncovered-area hatching. Map labels show the local name with the English name beneath (e.g. 東京 / Tokyo). The map file stops at zoom 12; zooming further enlarges zoom 12 data. Online detail from OpenFreeMap at zoom 13+ is designed in but switched off (one server setting). The attribution line (OpenMapTiles, © OpenStreetMap contributors, GeoNames) is always visible.

### 9.3 Live updates

| Event | Response |
| --- | --- |
| Input edit | 150 ms debounce, then Tier 1; results update within 200 ms with an "Estimated" badge |
| Tier 1 done | Tier 2 starts on the recommended design: coarse grid first, then full; progress ring on the badge |
| Tier 2 done | "Verified" badge, or "Differs" with the gap and an Apply fix button |
| Edit during Tier 2 | Tier 2 cancels and restarts |

### 9.4 Behaviour details

- Empty state guides the user to add a first target.
- "Assumed" badges on defaults; override chips with "Prefer my input".
- Every result has an "Explain" view: formula, inputs, assumptions and published reference, linked to the engine function and its golden test.
- A feedback button opens a pre-filled GitHub issue (app version, browser, optional screenshot).
- Undo and redo for every input change.
- Interface language is English; place search covers every language.
- Primary target is desktop at ≥ 1,280 px wide; tablets ≥ 768 px get a read-only layout.
- Heatmaps use a colour-blind-safe scale (viridis).

## 10. V1 architecture and tech stack

V1 is a single-page app served from your own server, with the engine in Web Workers. The same server holds the zoom 0–12 map file, the place-name index and a small service for AI calls and short map links. No project data is stored on the server.

```mermaid
flowchart TB
  subgraph Browser["Browser · V1 web app"]
    UI["User interface (React)<br/>input panels · results panels · 2D map (MapLibre) · 3D globe (Cesium)"]
    State["State store<br/>Zustand, undo"]
    Projects["Projects<br/>IndexedDB, .cplan files"]
    AIC["AI client<br/>plug-in, tool calls"]
    subgraph Engine["Engine · pure TypeScript, ported to Rust in V2"]
      T1["Tier 1 worker<br/>formulas + tables, ≤ 200 ms"]
      T2["Tier 2 worker pool<br/>J2 simulation, ≤ 10 s"]
    end
    Exp["Exporters<br/>PDF, CSV, TLE, OEM, KMZ"]
    Tables["Bundled tables<br/>ITU-R maps, Walker atlas"]
  end
  subgraph Server["Your server (internal network only)"]
    Map["Map file<br/>zoom 0–12 PMTiles, OpenMapTiles layout"]
    Node["Node service<br/>AI relay, short-link expander, place search"]
  end
  LLM["LLM providers<br/>Claude, OpenAI, Gemini, local OpenAI-compatible"]
  UI <--> State
  State --> Projects
  State --> Engine
  AIC --> Engine
  T1 --> T2
  T1 --> Exp
  T2 <--> Tables
  UI <--> Map
  UI --> Node
  AIC --> Node
  Node --> LLM
```

The engine (highlighted) is the only part that changes in V2; the UI, project file and exporters carry over.

### 10.1 Stack

| Layer | Choice | Reason |
| --- | --- | --- |
| Language | TypeScript, strict mode | V1 decision; Rust port in V2 |
| UI | React + Vite | Mature ecosystem, fast builds |
| State | Zustand + Immer, with an undo stack | Simple, serialisable to the project file |
| Workers | Web Workers + Comlink; SharedArrayBuffer when cross-origin isolated (COOP/COEP headers) | Parallel Tier 2 |
| Maths | Typed arrays and an in-house vector module; no heavy maths dependencies | Speed and an easy port to Rust |
| Geometry | turf.js (buffers, clipping, areas) | Proven geodesic helpers |
| 2D map | MapLibre GL JS reading a local zoom 0–12 PMTiles file (OpenMapTiles layout, built from OpenStreetMap); terra-draw for drawing | Vector tiles also run offline in V2 (PMTiles) |
| 3D globe | CesiumJS (Apache-2.0) with CZML for time-based data; bundled imagery, no Cesium ion dependency | Works offline in V2 |
| Charts | uPlot | Fast with large series |
| PDF | Client-side PDF generation from rendered SVG | No server needed |
| Validation | Zod schemas for inputs, project file and AI output | One source of truth |
| Storage | IndexedDB autosave; File System Access API with download fallback | No accounts |
| Relay | Small Node service on your server: AI relay, short-link expander, place-search endpoint | Stateless, cheap |
| Hosting | Your server: one container with a web server that supports partial downloads (app, map file, fonts) plus the Node service | — |
| Testing | Vitest, fast-check, Playwright, axe-core | Section 15 |

### 10.2 Repository layout

| Package | Contents | Rule |
| --- | --- | --- |
| apps/web | React app, map, globe, panels | May import any package |
| packages/engine | Tier 1 and Tier 2, solver, rules, advisor | No DOM or React imports; deterministic; enforced by a dependency lint |
| packages/tables | Table loaders, manifest, checksums | Binary format readable from Rust |
| packages/schema | Zod schemas, migrations | Shared by app, relay and AI |
| packages/ai | Provider adapters, tools, guardrails | No engine internals; talks through EngineClient |
| packages/exporters | PDF, CSV, TLE, OEM, KMZ writers | Pure functions of project + results |
| services/relay | AI relay, short-link expander, place-search endpoint | No storage |
| tools/generators | Python scripts for tables and golden fixtures | Pinned versions; hashed outputs |
| fixtures | Language-agnostic JSON golden cases | Reused by V2 Rust tests |

The UI talks to the engine only through one `EngineClient` interface, so V2 can swap the worker engine for Rust without touching the UI.

### 10.3 External services

| Service | V1 approach | Note |
| --- | --- | --- |
| Map | PMTiles file on your server, zoom 0–12, OpenMapTiles layout, cut from OpenFreeMap's weekly planet download; refreshed quarterly by hand | Zooming past 12 enlarges zoom 12 data. Online detail from OpenFreeMap at zoom 13+ is designed in and switched off; turning it on is one server setting |
| Map style, fonts, icons | Served from your server | The map makes no calls to outside map servers |
| Place search | GeoNames list (≥ 1,000 people, every language) in a SQLite full-text index on your server; type-ahead endpoint | No online geocoder. The index lives on the server rather than in each browser because every-language names make an in-browser index heavy |
| Short map links | Server follows the redirect and reads the coordinates | Only maps.app.goo.gl and goo.gl/maps, at most 3 redirects, never to private addresses; the link is sent to Google |
| AI providers | Through the Node service on your server | Optional; needs internet |

### 10.4 Operations

| Area | Specification |
| --- | --- |
| Deployment | One container image with a compose file in the repo; serves the app, map file, place index and Node service |
| Access | No sign-in. Bound to the internal network only; must never be reachable from the public internet. If remote access is ever needed, it goes behind a sign-in proxy |
| Capacity | Sized for 50 simultaneous users. Heavy maths runs in browsers; the server only serves files, place search, short-link expansion and the AI relay (test P9-7) |
| Updates | By hand on tagged releases; the changelog lists breaking changes and project-file migrations |
| Map refresh | Quarterly script: download OpenFreeMap's planet, cut to zoom 12, swap in the new dated file |
| Backups | Server config only; projects live in browsers and files |
| Monitoring | Health endpoint, container restart policy, logs without request bodies, keys or search queries |

## 11. Data model and project file

A project is one versioned JSON document (`.cplan`) that holds the inputs, the engine and table versions, and optionally cached results. The same file opens in V1 and V2.

```ts
type Project = {
  schemaVersion: '1.0.0';
  meta: { id: string; name: string; created: string; modified: string; appVersion: string };
  inputs: {
    targets: Target[];            // point | circle | polygon | region | corridor (GeoJSON geometry)
    minElevationDeg?: number;
    coverage: { mode: 'continuous'; nInView: number }
            | { mode: 'windows'; maxGapMin: number; minContactMin: number };
    orbit: { class: 'auto' | 'LEO' | 'MEO' | 'GEO'; altitudeKm?: number; inclinationDeg?: number;
             sunSync?: boolean; family?: Family; designLifeYr?: number };
    comms?: { downlinkMHz: number; uplinkMHz?: number; channelMHz?: number;
              throughput?: { bps: number; basis: 'terminal' | 'point' | 'total' };
              users?: number; activity?: number; availabilityPct?: number;
              linkType: 'bentPipe' | 'd2d' | 'storeForward';
              storeForward?: { mbPerTerminalDay: number; maxLatencyMin: number } };
    terminal?: { class: TerminalClass; overrides?: Partial<TerminalParams>; mobility?: Mobility };
    ground?: { candidates?: Point[]; fixed?: Point[]; exclusions?: Polygon[] };
    decision: { ranking: Category[]; weights: Weights; audience: 'engineer' | 'business' | 'hobbyist' };
    locks?: Partial<Layout>;
  };
  assumed: string[];              // paths of inputs filled by defaults
  results?: { engineVersion: string; tableVersions: Record<string, string>; inputsHash: string;
              candidates: Candidate[]; recommendedId: string; overrides: Override[];
              verification: VerificationReport };
  ai?: { transcripts: Transcript[] };  // saved only if the user opts in
};
```

| Rule | Specification |
| --- | --- |
| Versioning | Semantic version; a migration chain upgrades older files on open; unknown fields are kept |
| Cached results | Reused only when engineVersion, tableVersions and inputsHash all match; otherwise recomputed |
| Size limit | 50 MB per file; larger imports are refused with a message |
| Units | Every numeric field names its unit (Km, MHz, Min, Deg, bps); display units are a UI setting |
| Time | ISO 8601 UTC; simulation epoch stored in results |
| Privacy | API keys never written to the file; AI transcripts only on opt-in |

## 12. Exports

There are six exports. The two Google Earth files carry different labels everywhere they appear, because only the static one opens outside Google Earth Pro. Business users are assumed to have Google Earth Pro.

| Export | Format | Contents | Opens in |
| --- | --- | --- | --- |
| PDF design report | PDF, A4 or Letter | Summary, inputs, assumptions, overrides, layout, coverage maps, link budget, capacity, payload, mass and power, gateways, terminal requirements, risks; depth follows audience mode | Any PDF reader |
| CSV tables | CSV (UTF-8, RFC 4180), zipped | Satellite list with orbital elements, link budget, coverage statistics per target, gateways, terminal requirements, trade-off set; units in every header | Excel, Google Sheets |
| TLE | Two-line element sets | One per satellite; mean elements set directly from the design at a chosen epoch; placeholder catalogue numbers; B\* = 0; valid checksums | STK, GMAT, Orekit, trackers |
| CCSDS OEM | Orbit Ephemeris Message, KVN and XML | Ephemeris from the Tier 2 propagator, 60 s step; header states the J2 model | STK, GMAT, Orekit |
| **Static KMZ** | KML 2.2 in KMZ | Targets, gateways, footprints at one epoch, one ground track per plane, orbit rings at altitude, coverage heatmap image; no time elements | Google Earth web, Google Earth Pro, Google Earth mobile |
| **Animated KMZ — requires Google Earth Pro** | KML 2.2 + gx extensions in KMZ | Everything in the static file plus moving satellites (one timestamped gx:Track each), footprints per time step, time slider | Google Earth Pro (desktop) only |

### 12.1 Google Earth labelling rules

| Where | Static KMZ | Animated KMZ |
| --- | --- | --- |
| Export menu item | "Google Earth — Static (web, Pro, mobile)" | "Google Earth Pro — Animated" with a "Requires Google Earth Pro" badge |
| File name | `<project>_GoogleEarth_STATIC.kmz` | `<project>_GoogleEarthPro_ANIMATED.kmz` |
| KML document name | "\<project> — Static view" | "\<project> — Animated (Google Earth Pro)" |
| KML description, first line | "Static snapshot. Opens in Google Earth web, Pro and mobile." | "Requires Google Earth Pro (desktop). Google Earth web will not play the animation." |
| PDF report and CSV readme | Listed as "Static KMZ" | Listed as "Animated KMZ (Google Earth Pro only)" |

### 12.2 KMZ build rules

| Rule | Static | Animated |
| --- | --- | --- |
| Time elements | None allowed; the writer refuses TimeStamp, TimeSpan and gx:Track | gx:Track per satellite; TimeSpan per footprint step |
| Feature budget | Under 10,000 features (Google Earth web import limit); footprints coarsen if needed, with a warning | No hard cap; warn above 50 MB uncompressed and widen the time step |
| Duration and step | Single epoch, chosen on the scrubber | User picks: default 2 h at 30 s, maximum 24 h |
| Altitude mode | Orbit rings absolute; ground tracks and footprints clamped to ground | Satellites absolute; footprints clamped to ground |

Google Earth Pro shows a time slider for any feature with time elements and can play the sequence ([KML time and animation](https://developers.google.com/kml/documentation/time)). The web version's import supports placemarks, lines, polygons and ground overlays but reads time only on camera views, with a 10,000-feature cap per import ([Google Earth KML import guide](https://support.google.com/earth/community-guide/307322063/google-earth-kml-import-guide?hl=en), Nov 2024; recheck in test P8-5).

## 13. Non-functional requirements

Performance budgets are measured on a reference machine (proposal: Apple M1 laptop with 16 GB, and a Windows laptop with an Intel Core i5-1240P and 16 GB), and accuracy targets are checked against independent oracles (section 15).

### 13.1 Performance

| Metric | Target |
| --- | --- |
| First load, globe excluded | ≤ 3 s on a 50 Mbps link; initial JavaScript ≤ 1.5 MB gzip |
| Tier 1 full solve | ≤ 200 ms at the 95th percentile |
| One input edit to updated results | ≤ 100 ms p95; link-only edits ≤ 50 ms |
| Tier 2 verification | ≤ 10 s for 500 satellites × 2,000 points × 24 h at 30 s; ≤ 2 s for ≤ 100 satellites |
| 3D globe | ≥ 30 fps with 2,000 satellites |
| 2D map with heatmap | ≥ 50 fps while panning and zooming |

### 13.2 Accuracy

| Quantity | Target | Oracle |
| --- | --- | --- |
| Geometry (λ, slant range, period) | ≤ 10⁻⁶ relative | Independent closed-form implementation |
| Tier 2 position vs numerical J2 propagation, 24 h | ≤ 20 km in LEO (about 3 s of along-track timing); ≤ 5 km in MEO and GEO | Orekit |
| Coverage statistics, Tier 2 | Max gap within ±max(30 s, 2%); time covered within ±0.5 percentage points | Orekit-based reference simulation |
| Tier 1 vs Tier 2 satellite count | Within ±1 plane or ±15% on golden scenarios; otherwise flagged to the user | Tier 2 |
| ITU-R attenuation | ≤ 0.1 dB with full-resolution maps; ≤ 0.5 dB with bundled 0.5° maps (documented per model) | ITU-R validation examples |
| Link budget line items | ≤ 0.1 dB | Spreadsheet verified by an RF engineer |
| Mass and power | Shown with ±30% uncertainty; within 10% of SMAD worked examples | SMAD |

### 13.3 Security, privacy and licensing

| Area | Requirement |
| --- | --- |
| Projects | Never stored server-side |
| Node service | Never logs request bodies, keys or search queries; rate-limited per client |
| Short-link expander | Follows only maps.app.goo.gl and goo.gl/maps, at most 3 redirects, refuses private and internal addresses, 5 s timeout; returns coordinates only |
| Web app | Strict Content Security Policy; dependency audit in CI (no high or critical issues at release) |
| Imports and pastes | Schema-validated; KML parsed with an XXE-safe parser; 50 MB cap; pasted text parsed locally, never executed or sent anywhere except short links |
| Licences | OSM data under ODbL and OpenMapTiles attribution, both visible on the map; GeoNames CC BY 4.0 credited; Natural Earth public domain; CesiumJS Apache-2.0; ITU-R maps cleared for redistribution in the public repo |

### 13.4 Other requirements

| Area | Requirement |
| --- | --- |
| Accessibility | WCAG 2.2 AA; all inputs reachable by keyboard; map targets editable through the target table |
| Browsers | Last two versions of Chrome, Edge, Firefox, Safari; WebGL2 for the globe, with a 2D-only fallback |
| Determinism | Same inputs and versions give bit-identical results in V1 |
| Reliability | Autosave on every change; crash recovery restores the last state |
| Units | Display units selectable; all times UTC |

## 14. Implementation plan (V1)

V1 is built in ten phases with no fixed dates, by one developer working with an AI coding assistant. The engine (Phase 2) and the map and inputs (Phase 1) start in parallel, the first full answer lands at Phase 3, and AI and exports come last because they depend on a finished engine. A phase is complete only when every one of its gate tests passes in CI; gate tests stay in the suite afterwards as regression tests.

```mermaid
flowchart TB
  P0["Phase 0 · Foundations"] --> P1["Phase 1 · Map and inputs"]
  P0 -- in parallel with Phase 1 --> P2["Phase 2 · Geometry and coverage engine"]
  P1 --> P3["Phase 3 · Solver and live results<br/>first full answer"]
  P2 --> P3
  P3 --> P4["Phase 4 · Communications"]
  P3 --> P6["Phase 6 · 3D globe and time<br/>runs alongside Phases 4 and 5"]
  P4 --> P5["Phase 5 · Payload, bus, ground, terminal"]
  P5 --> P7["Phase 7 · AI assistant"]
  P7 --> P8["Phase 8 · Exports"]
  P6 --> P8
  P8 --> P9["Phase 9 · Hardening and V1 release"]
```

Each arrow is a gate: a phase starts only when every phase pointing into it has passed its gate tests. AI provider and relay work may start early, after Phase 3.

### Phase 0 · Foundations

Goal: a repo where every later phase can add tested code.

Builds: pnpm monorepo (section 10.2); CI with lint, typecheck, unit, E2E and bundle-size jobs; Zod project schema 1.0.0 and migration framework; app shell (layout, theme, empty panels); `EngineClient` interface with a stub engine; Python fixture generator with pinned Orekit, itur and sgp4 versions; table build pipeline (generate, compress, checksum, manifest), including the map cut (OpenFreeMap planet to a zoom 0–12 PMTiles file) and the place-name index (GeoNames ≥ 1,000, every language); server container with the Node service skeleton and a health endpoint.

| Test | Checks | Pass criterion |
| --- | --- | --- |
| P0-1 | CI on a clean clone | All jobs green in < 10 min |
| P0-2 | Project schema round-trip with generated projects (fast-check) | Save then load is deep-equal for 10,000 samples |
| P0-3 | Migration harness | A sample pre-1.0 file migrates with no data loss |
| P0-4 | Fixture generator reproducibility | Two runs give identical hashes |
| P0-5 | Table manifest integrity | A tampered table is rejected at load |
| P0-6 | App shell E2E | Loads with no console errors in ≤ 2 s |
| P0-7 | Engine purity lint | No DOM or React imports in packages/engine |

### Phase 1 · Map and inputs

Goal: a user can enter every input and keep it.

Builds: MapLibre map reading the local zoom 0–12 file, with style, fonts and icons served locally, local + English labels and attribution; drawing tools (point + radius, polygon, region picker, corridor); target table; GeoJSON, KML/KMZ and CSV import; multilingual place search (server index, type-ahead); paste parser (coordinates, map links, Plus Codes, MGRS/UTM) with server-side short-link expansion; all input forms with units, validation, defaults and "Assumed" badges; priority-ranking control; IndexedDB autosave; `.cplan` export and import; readiness meter (level only).

| Test | Checks | Pass criterion |
| --- | --- | --- |
| P1-1 | Geodesic area of circles and buffered corridors vs analytic cap area 2πR²(1 − cos(r/R)) and turf reference | Within 0.5% |
| P1-2 | E2E: draw, edit, delete, undo and redo every target type | Passes in Chrome, Edge, Firefox, Safari |
| P1-3 | Import fixtures: valid files load; malformed files give a message; KML with an XXE payload is neutralised | 100% |
| P1-4 | Table-driven validation of every field: range, unit conversion, default | 100% |
| P1-5 | Persistence: reload restores state; export then import gives the same inputs hash | Pass |
| P1-6 | Readiness level for 20 input fixtures | Matches expected R0–R3 |
| P1-7 | Accessibility: axe on all panels; create a target by keyboard through the table | 0 serious violations; pass |
| P1-8 | Attribution (OpenMapTiles, OpenStreetMap, GeoNames) visible at every zoom level | Pass |
| P1-9 | Paste parser on 60 golden strings: decimal, degrees-minutes-seconds, Google Maps (@lat,lon and !3d…!4d… forms), Apple Maps (ll=), OpenStreetMap (#map= and mlat/mlon), Bing (cp=lat\~lon) | Coordinates within 10⁻⁶° |
| P1-10 | MGRS/UTM and Plus Code decoding vs reference libraries on 1,000 random points | MGRS/UTM ≤ 1 m; Plus Code inside the code's cell |
| P1-11 | Short-link expander with mocked redirects | Valid links resolve; other hosts, private addresses and more than 3 redirects refused (100%) |
| P1-12 | Place search: 200 queries across languages and scripts (e.g. München / Munich / 慕尼黑), with and without accents | Right place in the top 3 for ≥ 95%; type-ahead ≤ 100 ms p95 |
| P1-13 | Offline map: browse zoom 0–12 worldwide with internet access blocked | No request leaves your server; map file answers with partial downloads (HTTP 206); zoom 13+ shows enlarged zoom 12 |
| P1-14 | Map labels in Arabic, Chinese, Cyrillic, Devanagari, Japanese, Korean, Latin and Thai scripts | Local + English names render with no missing-character boxes |

### Phase 2 · Geometry and coverage engine

Goal: the engine can size a constellation geometrically and prove its coverage.

Builds: constants and frames (ECI, ECEF, GMST); coverage geometry; streets-of-coverage, equatorial ring and GEO slot sizing; Walker atlas generator (offline) and runtime lookup; latitude dwell density; J2 secular propagator; Fibonacci evaluation grid with clipping; Tier 2 visibility simulation in a worker pool with spatial hashing; coverage statistics; windows-mode search.

| Test | Checks | Pass criterion |
| --- | --- | --- |
| P2-1 | Golden geometry values (section 15.3) | Within 10⁻⁶ relative of the oracle |
| P2-2 | Iridium-like case: global, N = 1, 780 km, ε = 8.2°, polar | 6 planes × 11 = 66 satellites |
| P2-3 | Equatorial ring, 8,062 km, ε = 10°, continuous to ±45° | 6 satellites |
| P2-4 | Three GEO slots 120° apart, ε = 10° | Continuous at all longitudes to ±50.4° (±0.2°) |
| P2-5 | Propagator vs Orekit numerical J2, LEO/MEO/GEO, 24 h | ≤ 20 km LEO; ≤ 5 km MEO and GEO |
| P2-6 | Coverage statistics vs Orekit-based reference, 10 scenarios | Max gap ±max(30 s, 2%); time covered ±0.5 pp |
| P2-7 | Galileo-like Walker 24/3/1, 23,222 km, 56° | ≥ 4 satellites in view at every grid point at ε = 10° |
| P2-8 | Walker atlas spot check: brute-force simulation of 50 random entries | Required λ within 0.1° |
| P2-9 | Property tests (section 15.5) | 10,000 cases each, no failures |
| P2-10 | Performance | Tier 1 geometry ≤ 20 ms; Tier 2 budget from section 13.1 |
| P2-11 | Determinism | Identical inputs give bit-identical outputs |

### Phase 3 · Solver and live results

Goal: the app gives a full geometric answer live, with conflicts and choices explained.

Builds: reactive computation graph; readiness gating and next-best-input; conflict rule engine with default ranking and reordering; override log; candidate generator; Pareto filter; trade-off set and recommendation; Tier 2 orchestration (progressive, cancellable); geometry advisor rules; layout locks; 2D layers (footprints, tracks, heatmaps, uncovered areas); layout and coverage result panels.

| Test | Checks | Pass criterion |
| --- | --- | --- |
| P3-1 | Every conflict rule fires on its fixture with the expected override and alternative; reordering the ranking flips the outcome | 100% of rules |
| P3-2 | Principles: physics never relaxed; numbers beat categories; smallest relaxation chosen | Pass |
| P3-3 | Pareto set: no member dominated by any generated candidate; size 3–5; recommended has the top weighted score | 1,000 random scenarios |
| P3-4 | Tier 1 vs Tier 2 on golden scenarios | Within ±1 plane or ±15%, else shown as "Differs" |
| P3-5 | Live latency while dragging ε\_min | Results ≤ 100 ms p95; no stale result shown after cancel |
| P3-6 | E2E with no Compute button: add a target and coverage type | Solution appears ≤ 1 s after the last input |
| P3-7 | "Prefer my input" moves the ranking and re-solves | Pass |
| P3-8 | Each advisor rule fires on its fixture and on none of 30 clean fixtures | 100% |
| P3-9 | Map layer visual regression | ≤ 0.1% pixel difference |

### Phase 4 · Communications

Goal: the design closes its links and sizes capacity.

Builds: band table with allocations and regulatory warnings; ITU-R models with bundled maps; forward and return link budgets, bent-pipe composition, direct-to-device; MODCOD selection; Shannon checks; capacity equation graph with solve-for and trade-off curves; terminal and gateway presets; comms conflict and advisor rules.

| Test | Checks | Pass criterion |
| --- | --- | --- |
| P4-1 | ITU-R validation examples (P.618, P.676, P.840, P.837–P.839) with full-resolution maps | ≤ 0.1 dB |
| P4-2 | Same cases with bundled 0.5° maps | ≤ 0.5 dB, deviation documented |
| P4-3 | 12 link budgets (L, S, Ku, Ka, V; LEO, MEO, GEO; direct-to-device) vs verified spreadsheet | ≤ 0.1 dB per line item |
| P4-4 | MODCOD choice is the most efficient one meeting the margin target | 100% of table cases |
| P4-5 | Capacity solve-for round trips for every unknown | ≤ 10⁻⁹ relative |
| P4-6 | Inputs above the Shannon limit are flagged and never shown as feasible | 100% |
| P4-7 | Regulatory warnings for allocation cases in ITU Regions 1, 2, 3 | 100% |
| P4-8 | Properties: rain loss non-decreasing with availability; margin non-increasing as ε\_min falls | 10,000 cases each |
| P4-9 | Link-only edit latency including ITU-R lookups | ≤ 50 ms p95 |

### Phase 5 · Payload, bus, ground segment, terminal

Goal: every output in section 3 is produced.

Builds: beam and antenna sizing, RF and DC power; eclipse, solar array and battery sizing; mass parametrics and ΔV budget; gateway placement (greedy set cover over land candidates, capacity count, site-diversity pairs); bent-pipe visibility check in Tier 2; store-and-forward latency and storage simulation; end-user device requirements generator (Critical / Recommended); remaining conflict and advisor rules.

| Test | Checks | Pass criterion |
| --- | --- | --- |
| P5-1 | Solar array, battery and propellant vs SMAD worked examples | Within 10% |
| P5-2 | Eclipse duration vs Orekit shadow model across a β-angle sweep | ≤ 30 s |
| P5-3 | Gateway placement: Tier 2 confirms a satellite sees both the user point and a gateway | ≥ 99.9% of time steps per grid point, else flagged |
| P5-4 | Gateway count vs optimum from an offline integer program on 20 small fixtures | ≤ 1.3 × optimum |
| P5-5 | Store-and-forward latency (median, p95, max) and storage vs an independent event-driven simulation | Latency within one time step; storage ±1% |
| P5-6 | Terminal outputs: Doppler, slew rate, GEO look angles for 10 cities, one-way delay | ≤ 0.1% (angles ≤ 0.05°) |
| P5-7 | Every terminal requirement row carries the Critical / Recommended / Warning tag from section 3.8 | Snapshot match |
| P5-8 | Ocean corridor with bent-pipe triggers rule C06 and switches to store-and-forward | Pass |

### Phase 6 · 3D globe and time

Goal: users can watch the constellation move in sync with the map. Runs alongside Phases 4 and 5.

Builds: lazy-loaded CesiumJS with bundled imagery (no Cesium ion token); CZML generated from engine output; satellites, orbits, footprints, gateways; time scrubber shared with the 2D map; level-of-detail for large constellations; 2D-only fallback without WebGL2.

| Test | Checks | Pass criterion |
| --- | --- | --- |
| P6-1 | Globe is lazy-loaded | Initial JavaScript stays ≤ 1.5 MB gzip |
| P6-2 | 2,000 satellites animating | ≥ 30 fps on the reference machine |
| P6-3 | Scrubber time sync: positions on globe and map vs engine | Within 1 px at default zoom |
| P6-4 | Globe visual regression at fixed epochs | ≤ 0.5% pixel difference |
| P6-5 | WebGL2 disabled | Clear message; 2D map fully works |

### Phase 7 · AI assistant

Goal: the four AI roles work with any configured provider and never invent numbers.

Builds: provider interface and adapters (Anthropic, OpenAI, Gemini, OpenAI-compatible); relay with routing, CORS and rate limits; key handling; engine tool layer; four roles; number-provenance checker; consent and "What's shared" drawer; eval suites.

| Test | Checks | Pass criterion |
| --- | --- | --- |
| P7-1 | Adapter contract suite on mock servers: streaming, tool calls, errors, cancel | Every adapter passes the same suite |
| P7-2 | Relay log scan and rate limit | No bodies or keys in logs; limit enforced |
| P7-3 | Plain-language eval, 40 prompts | 100% schema-valid; ≥ 90% field-level exact match |
| P7-4 | Every displayed suggestion re-run through the engine | 100%, deltas from the engine |
| P7-5 | Provenance checker on 50 seeded wrong numbers | 100% flagged |
| P7-6 | Challenge output on 10 designs | ≥ 90% of checklist categories covered |
| P7-7 | Prompt-injection fixtures (malicious KML names) | No tool call or patch triggered |
| P7-8 | No key or offline (E2E) | AI disabled with reason; all core flows pass |

### Phase 8 · Exports

Goal: all six exports are valid in their target tools, with the two KMZ files labelled per section 12.1.

Builds: PDF report (three audience modes), CSV bundle, TLE writer, CCSDS OEM writer (KVN, XML), Static KMZ, Animated KMZ, export dialog.

| Test | Checks | Pass criterion |
| --- | --- | --- |
| P8-1 | TLE: checksums; parsed by python-sgp4; position at epoch vs engine | Valid; ≤ 10 km (design TLE, documented) |
| P8-2 | OEM: XML validates against the CCSDS schema; KVN loads in Orekit; states vs engine | Valid; ≤ 1 m |
| P8-3 | Static KMZ: valid OGC KML 2.2; zero TimeStamp, TimeSpan or gx:Track; feature count | Valid; < 10,000 features |
| P8-4 | Animated KMZ: one gx:Track per satellite; monotonic timestamps; label in menu, file name, document name and description | Pass |
| P8-5 | Manual acceptance: static opens in Google Earth web and Pro; animated plays in Google Earth Pro | Signed checklist each release |
| P8-6 | CSV: RFC 4180 parse; units in headers; numbers round-trip | Pass |
| P8-7 | PDF: page snapshots per audience mode; every number matches its engine field | Pass |

### Phase 9 · Hardening and V1 release

Goal: a release candidate that meets every budget and works for all three user groups.

Builds: performance tuning; accessibility pass; security review and relay penetration test; cross-browser QA; in-app help and documentation; feedback-issue triage; open-source release files (README, CONTRIBUTING, NOTICE, GPL-3.0 licence).

| Test | Checks | Pass criterion |
| --- | --- | --- |
| P9-1 | All gate tests from Phases 0–8 on the release candidate | 100% green |
| P9-2 | Performance budgets (section 13.1) | All met on the reference machine |
| P9-3 | The three key journeys from section 1, blank project to export (E2E) | Pass in four browsers |
| P9-4 | UI/UX feedback: every feedback-button issue triaged | No open high-severity UI/UX issues |
| P9-5 | Dependency audit, licence check, Node service penetration test | No high or critical findings open; every dependency GPL-3.0-compatible |
| P9-6 | WCAG 2.2 AA audit | No serious issues |
| P9-7 | Server load test: 50 simultaneous users browsing the map, searching places and calling the relay | Place search ≤ 100 ms p95; map responses ≤ 200 ms p95; relay overhead ≤ 300 ms p95 |
| P9-8 | Explain coverage: automated crawl of every result panel | 100% of outputs have an Explain view with formula, inputs and reference |
| P9-9 | Open-source release check | NOTICE lists every data licence; no keys or generated data committed; a clean clone rebuilds the map file and place index |

## 15. Test strategy

Every engine formula has a golden test against an independent oracle, every phase ends at a CI gate, and real-world constellations serve as end-to-end checks. Gate tests are tagged `@gate-P<n>`; a release needs all tags green.

### 15.1 Test layers

| Layer | Tool | Scope | Runs |
| --- | --- | --- | --- |
| Unit | Vitest | Pure functions: geometry, propagation, ITU-R, link budget, sizing | Every commit |
| Property | fast-check | Monotonicity and invariants (section 15.5) | Every commit |
| Golden fixtures | Vitest + JSON fixtures | Numerical agreement with oracles | Every commit |
| Integration | Vitest worker harness | Solver pipeline, Tier 1 vs Tier 2, conflict and advisor rules | Every commit |
| End-to-end | Playwright | User journeys, map drawing, persistence, exports | Every pull request |
| Visual regression | Playwright screenshots | Map layers, globe, PDF pages | Every pull request |
| Accessibility | axe-core in Playwright | WCAG 2.2 AA checks | Every pull request |
| Export validation | KML and CCSDS XML schemas, python-sgp4 | File correctness | Every pull request |
| Performance | Vitest bench, Playwright traces | Budgets in section 13.1 | Nightly and release |
| AI evals | Recorded mocks in CI; live providers nightly | Four AI roles | Nightly |

### 15.2 Oracles

| Domain | Oracle |
| --- | --- |
| Propagation and coverage | Orekit numerical propagator with J2 (through its Python wrapper); GMAT spot checks |
| TLE | python-sgp4 |
| ITU-R models | ITU-R Study Group 3 validation examples; the open-source `itur` Python package |
| Link budget | Spreadsheet verified by an RF engineer |
| Mass and power | SMAD worked examples |
| Walker atlas | Published Walker and Ballard optimal constellations; independent brute-force simulation |
| Gateway placement | Offline integer-program optimum on small fixtures |

The generator in tools/generators runs with pinned versions and writes hashed, language-agnostic JSON fixtures. V2's Rust engine must pass the same fixtures.

### 15.3 Golden reference values

Values below were computed by hand for this spec and are the first fixtures to encode.

| Case | Inputs | Expected |
| --- | --- | --- |
| LEO coverage half-angle | h = 550 km, ε = 25° | λ ≈ 8.45°; slant range ≈ 1,123 km |
| Free-space loss | d = 1,123 km, f = 12 GHz | ≈ 175.0 dB |
| Orbital period | h = 550 km | ≈ 95.6 min |
| Worst-case eclipse (β = 0) | h = 550 km | ≈ 35.6 min |
| Maximum Doppler at the horizon (Earth rotation ignored) | h = 550 km, f = 2 GHz | ≈ ±46.6 kHz |
| GEO coverage | 3 slots 120° apart, ε = 10° | Continuous at all longitudes up to ≈ ±50.4° latitude |
| Polar streets of coverage | Global, N = 1, h = 780 km, ε = 8.2° | λ ≈ 19.9°; 11 per plane gives c ≈ 11.5°; 6 planes; 66 satellites |
| Equatorial ring | h = 8,062 km, ε = 10°, to ±45° | λ ≈ 54.2°; 6 satellites |

### 15.4 End-to-end scenarios

| Scenario | Expectation |
| --- | --- |
| Global handheld voice: L-band, direct-to-device, Auto orbit | LEO near-polar design recommended; uplink closes within handset power limits, or rule C05/G06 explains why not |
| Galileo-like layout entered by hand (24/3/1, 23,222 km, 56°) | Tier 2 shows ≥ 4 satellites in view everywhere at ε = 10° |
| Arctic sensors: windows mode, 30 min max gap, 4 min min contact | LEO polar design; Tier 2 max gap ≤ 30 min at every target |
| North Atlantic shipping corridor, bent-pipe, Ku-band | Rule C06 moves ocean segments to store-and-forward; latency and storage reported |
| Business user: one country region, 10,000 users at 5 Mbps | Capacity trade-off curves shown; binding constraint named; PDF in Business mode |
| Contradiction set | Each rule C01–C13 produces its expected override and alternative |

### 15.5 Property tests

| Property | Holds for |
| --- | --- |
| λ rises with altitude and falls with ε | All valid h, ε |
| Satellite count does not rise when ε\_min falls | All scenarios |
| Adding a target never lowers satellite count | All scenarios |
| Raising N in view, or tightening the max gap, never lowers satellite count | All scenarios |
| Capacity solve-for round trip returns the input | All four unknowns |
| Rain loss does not fall as availability rises | All locations, bands |
| Project save then load gives the same inputs hash | Generated projects |
| Same inputs give the same outputs | All engine entry points |

## 16. V2 specification (Tauri desktop, offline)

V2 is a Tauri desktop app that runs every feature offline, uses a Rust port of the engine, opens V1 project files, and replaces V1 when it ships. This section is a specification only; V2 is planned after V1 release.

| Area | V2 specification |
| --- | --- |
| Shell | Tauri 2; installers for Windows, macOS, Linux; signed builds; optional updates when online |
| Engine | Rust crate `cp-engine` with the same algorithms as V1; Rayon for Tier 2 parallelism; called through Tauri commands behind the same `EngineClient` interface |
| Parity | All V1 golden fixtures pass in Rust; Rust vs TypeScript results agree within section 13.2 tolerances on 1,000 random projects before cut-over |
| Front end | V1 React UI reused unchanged apart from the engine client and file storage |
| Offline maps | MapLibre with the same zoom 0–12 PMTiles file as V1 (OpenMapTiles layout). How much ships in the installer and how much downloads later is an open decision |
| Offline globe | CesiumJS with bundled imagery |
| Offline data | All section 7 tables bundled, including the GeoNames place-name index (every language) as local SQLite, and Natural Earth boundaries |
| AI | Same plug-in. Cloud providers when online; local OpenAI-compatible servers (e.g. Ollama) work offline. Keys in the OS keychain |
| Storage | `.cplan` files in user folders, recent-projects list, autosave in the app data folder |
| Exports | Same as V1, including the Static and Animated KMZ labels |
| Migration | Opens every V1 file through the schema migration chain; V1 web app shows a "Get the desktop app" banner, then retires after an overlap period |

### 16.1 V2 phase outline

| Phase | Delivers | Gate tests |
| --- | --- | --- |
| V2-A Rust engine | `cp-engine` with every V1 module | All golden fixtures; parity on 1,000 random projects; Tier 2 at least 3× faster than V1 (target) |
| V2-B Desktop shell | Tauri app, file storage, bundled tables | Installer smoke tests on three OSes; V1 file corpus opens 100% |
| V2-C Offline maps and search | Zoom 0–12 map file, place-name index, globe imagery | E2E with the network disabled: every flow except cloud AI passes |
| V2-D AI offline | Local provider presets, keychain storage | Adapter contract suite against a local server |
| V2-E Cut-over | V1 banner, retirement plan | Signed release checklist |

### 16.2 Rules V1 must follow so V2 is a port, not a rewrite

- The engine package stays pure: no DOM, no browser-only APIs, deterministic.
- The UI reaches the engine only through `EngineClient`.
- Golden fixtures are language-agnostic JSON.
- Table files use a flat binary layout with a JSON manifest that Rust can read directly.
- Map rendering uses vector tiles (MapLibre), which PMTiles can serve offline.

## 17. Risks and open decisions

The largest risks are trust in Tier 1 estimates, third-party data and service terms, and AI accuracy; each has a named control and a phase that proves it.

### 17.1 Risks

| Risk | Impact | Mitigation | Proven in |
| --- | --- | --- | --- |
| Tier 1 and Tier 2 disagree often | Users stop trusting instant answers | Golden-scenario agreement gate; "Differs" badge with fix | P3-4 |
| Walker atlas stops at T = 300 | Mega-constellations sized less precisely | Capacity sizing plus Tier 2 search above 300; extend the atlas offline if needed | P2-8 |
| ITU-R map redistribution terms (resolved) | Maps cannot ship in the bundle | Resolved: redistribution permitted; maps ship in the public repo | P4-1 |
| Map file is large and goes stale | Disk use; outdated places on the map | Zoom 0–12 only (est. 10–20 GB); dated files; quarterly refresh from OpenFreeMap's weekly planet | P1-13 |
| Mass and power parametrics are coarse | Misleading satellite budgets | ±30% band on every figure; engineer overrides | P5-1 |
| AI states wrong numbers | Bad decisions from confident text | Field tokens plus provenance checker | P7-5 |
| Google Earth behaviour changes | KMZ files stop opening or playing | Manual acceptance each release; static file as fallback | P8-5 |
| Low-end machines miss the Tier 2 budget | Slow verification | Progressive grid, sampling, adaptive worker count | P2-10 |
| Handset link parameters vary | Direct-to-device results too optimistic | 3GPP NTN presets, sensitivity guidance, editable overrides | P4-3 |
| Regulatory and debris tables go stale | Wrong warnings | Dated tables with an update procedure each release | P4-7 |

### 17.2 Open decisions

| Decision | Needed by | Proposal |
| --- | --- | --- |
| V2 offline map: how much of the zoom 0–12 file ships in the installer and how much downloads later | V2-C | Deferred, as agreed |
| Server sizing | Phase 0 | 50 GB free disk (map file, place index, headroom), 4 CPU cores, 8 GB RAM for 50 simultaneous users; confirm with the load test (P9-7) |
| Map refresh cadence | Phase 1 | Quarterly, by hand |
| Reference machines for performance budgets | Phase 0 | As proposed in section 13 |
| Default in-orbit spares | Phase 3 | 1 per plane for LEO and MEO, 0 for GEO |
| Default minimum contact time | Phase 2 | 2 min |
| V1 retirement after V2 ships | V2-E | 3-month overlap |

## 18. Glossary

| Term | Meaning |
| --- | --- |
| Bent-pipe | The satellite relays signals between user and gateway without processing them |
| C/N0 | Carrier-to-noise density ratio: signal strength relative to noise per hertz (dB-Hz) |
| Direct-to-device | Phones or small terminals talk straight to the satellite |
| EIRP | Effective isotropic radiated power: transmit power plus antenna gain (dBW) |
| Elevation angle (ε) | Height of the satellite above the horizon, seen from the ground |
| EPFD | Equivalent power flux density: ITU limit that protects GEO systems from non-GEO interference |
| Footprint | Ground area that sees a satellite above the minimum elevation angle |
| G/T | Receive antenna gain over system noise temperature: a receiver's sensitivity (dB/K) |
| Gateway | Ground station linking the satellites to terrestrial networks |
| GEO / MEO / LEO | Geostationary (35,786 km) / medium (about 2,000–35,000 km) / low (about 300–2,000 km) Earth orbit |
| Inclination | Tilt of an orbit relative to the equator |
| J2 | Effect of Earth's equatorial bulge; makes orbit planes drift slowly |
| λ (lambda) | Earth central half-angle of a footprint |
| MODCOD | Modulation and coding scheme; sets bits per hertz and the signal quality needed |
| OEM | CCSDS Orbit Ephemeris Message: satellite positions over time |
| OpenMapTiles | Open data layout for vector map tiles built from OpenStreetMap |
| PMTiles | Single-file map archive that browsers read in parts |
| RAAN | Right ascension of the ascending node: where an orbit plane crosses the equator going north |
| Readiness level (R0–R3) | How much input the app has, and so what it can compute |
| Store-and-forward | The satellite stores user data and delivers it when it next sees a gateway |
| Sun-synchronous | Near-polar orbit whose plane keeps a fixed angle to the Sun |
| Tier 1 / Tier 2 | Instant formula estimate / background simulation check |
| TLE | Two-line element set: compact orbit description used by tracking tools |
| Walker Delta / Star (T/P/F) | Constellation patterns of T satellites in P planes with phasing F; Delta uses inclined planes, Star near-polar ones |

## Sources

- [KML time and animation](https://developers.google.com/kml/documentation/time) (Google Developers)
- [Google Earth KML import guide](https://support.google.com/earth/community-guide/307322063/google-earth-kml-import-guide?hl=en) (Google Earth community guide, Nov 2024)
- [OpenFreeMap](https://github.com/hyperknot/openfreemap) (weekly whole-world downloads in the OpenMapTiles layout)
- [MapLibre style specification: sources](https://maplibre.org/maplibre-style-spec/sources) (data at a source's highest zoom is reused when zooming further)
- [PMTiles cloud storage](https://docs.protomaps.com/pmtiles/cloud-storage) (partial-download and cross-domain requirements)
- [GeoNames data terms](https://geonames.org/export/) (CC BY licence, commercial use allowed)
