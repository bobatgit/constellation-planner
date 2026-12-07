# Changelog

All notable changes to this project. The format follows Keep a Changelog, and the project uses semantic versioning.

## [1.0.0] — release candidate

The first release candidate of the planner, built phase by phase against `PRD.md`.

### Added

- **Map and inputs.** A self-hosted vector base map, place search over a local GeoNames index, drawing tools for
  point, circle and polygon targets, region and corridor targets, a target table, import from GeoJSON, KML and CSV,
  paste from map links and coordinates, and the readiness meter with its next-best-input guidance.
- **Geometry and coverage.** A pure engine: propagator, coverage sampling, footprint geometry, and the Tier 2 verifier
  that checks a design at full settings. Coverage geometry uses the mean radius with WGS-84 ground points.
- **Solver.** A conflict engine of thirteen rules, candidate enumeration over the plan's ladders, a Pareto trade-off
  set, advisor cards with computed effects, and a results panel with the Estimated, Verified and Differs badge.
- **Communications.** Link physics from closed forms, MODCOD selection with a strict margin, a capacity model with
  exact solve-for round trips, and a band plan whose rows may only drive a regulatory warning when cited.
- **Payload and ground.** Beams and power, eclipse geometry, the mass chain with the rocket equation, greedy gateway
  cover, feeder visibility, store-and-forward simulation, and terminal look angles, Doppler and delay.
- **Globe and time.** A lazily loaded globe behind a WebGL2 gate with a visible fallback, one clock for both views, a
  draw budget, and CZML as the interchange format.
- **AI assistant.** Three provider adapters behind one event union, a relay that forwards a caller's key without
  storing or logging it, tools that are engine-backed, a provenance checker that compares dimension-matched claims, an
  injection guard that treats imported text as data, and evaluation scoring on structured fields.
- **Exports.** CSV, TLE, OEM in KVN and XML, static and animated KML inside a real KMZ archive, and a report whose
  numbers are engine tokens rather than typed figures.

### Known limitations

Recorded in `docs/user-inputs-needed-v1.md` and in each phase's evidence file, including: atmospheric tables and the
P.618 model, the MODCOD table, the SMAD parametrics, cited band rows, a live model for the AI evaluation suite, the
Walker atlas, and the reference-machine performance and pixel gates.
