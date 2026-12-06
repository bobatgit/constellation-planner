# Phase 6 Implementation Plan — 3D globe and time

Version 1.0 · 6 December 2026 · Companion to `PRD.md` section 14, Phase 6.

The purpose of Phase 6 is to let the user watch the constellation move, in sync with the map and the time scrubber, without the globe becoming a reason to wait on the first answer.

Phase 6 starts when P3-1 to P3-9 pass and runs beside Phases 4 and 5 (PRD section 14).

---

## 1. Scope

| In scope | Out of scope (later phase) |
| --- | --- |
| Lazy-loaded CesiumJS with bundled imagery, no Cesium ion token (PRD 10.1) | Any new physics: positions come from the Phase 2 propagator |
| CZML built from engine output (PRD 10.1) | AI assistance (Phase 7) |
| Satellites, orbit rings, footprints, gateways on the globe (PRD 9.1, 3.1) | Exports of globe imagery (Phase 8) |
| One time scrubber shared by the 2D map and the 3D globe (PRD 9.1) | |
| Level of detail for large constellations | |
| 2D-only fallback when WebGL2 is unavailable (PRD 13.4) | |

## 2. What earlier phases leave us

| Asset | Use in Phase 6 |
| --- | --- |
| Closed-form J2 propagator (Phase 2, PRD 4.5) | The position source for every frame; no numerical integration on the render path |
| Tier 2 visibility and footprints (Phase 2) | Footprint geometry per sample |
| Candidates and the chosen design (Phase 3) | The satellites to draw |
| Gateway positions (Phase 5) | Globe markers and feeder lines |
| Time scrubber in the 2D map (Phase 3, W3.8) | The globe joins the same control rather than adding a second one |
| Map attribution and licensing records (Phase 1, NOTICE) | Imagery licence is recorded the same way |

## 3. Decisions

Put to the `oracle` agent through the pi-subagents extension on 6 December 2026.

### 3.1 Oracle consultations

| # | Question | Answer summary | Decision |
| --- | --- | --- | --- |
| Q1 | What loading strategy keeps the globe out of the 1.5 MB initial budget and still feels instant? | Dynamic import on first globe open, then prefetch chunks and imagery metadata during idle after first paint. The globe stays outside the first load, which PRD 13.1 already excludes | D45 |
| Q2 | For 2,000 satellites over 24 h, generate CZML up front, in slices, or use a custom primitive? | Not static CZML for the span: 2,000 × 24 h at 30 s is about 5.7 million samples. Generate CZML slices only for export. Render through a custom data source that calls the engine position function each frame in batched typed arrays, with footprint sampling at 5–10 s | D46 |
| Q3 | What is the single authority for time and position so the two views stay within 1 px? | One clock in the store holding epoch and simulated time. Both views call the same engine position function at that instant. Drift comes from each library's own clock and interpolation, so never interpolate CZML for the render path | D47 |
| Q4 | How can globe screenshots hold a 0.5% tolerance across GPUs, and what should the WebGL2 fallback show? | Deterministic render: fixed epoch, fixed camera, atmosphere, starfield and time-based lighting disabled, pre-warmed tile cache, and a software renderer in CI so drivers do not vary. The fallback is an explicit message plus the fully working 2D map | D48 |

### 3.2 Decisions recorded

| ID | Decision | Consequence |
| --- | --- | --- |
| D45 | Cesium is dynamically imported on first globe open, with idle prefetch after first paint | P6-1 holds, and the globe does not delay the first answer |
| D46 | Render path is a custom data source sampling engine positions; CZML stays the export and interchange format | Frame rate is decoupled from CZML size. This is a deliberate reading of PRD 10.1, recorded here rather than assumed |
| D47 | One clock in the store; both views sample the engine at the scrubber time | P6-3 drift cannot come from two clocks |
| D48 | Pixel gates run with a fixed deterministic render on a software renderer; frame-rate gates run on the reference hardware (D19) | P6-4 is stable, and P6-2 is measured where PRD 13.1 says it should be |

### 3.3 Reading of PRD 10.1 to confirm

PRD 10.1 says "CesiumJS with CZML for time-based data". The render path here is a custom data source, and CZML is produced for the Animated KMZ export and for interchange in Phase 8.

The oracle flagged this as wording that must not be silently reinterpreted. It is raised in section 11 for confirmation, and no other requirement depends on it.

## 4. PRD deliverable to artifact map

| PRD section 14, Phase 6 builds | Artifact | Proved by |
| --- | --- | --- |
| Lazy CesiumJS with bundled imagery (PRD 10.1) | `apps/web/src/globe/loader.ts` | P6-1 |
| CZML from engine output (PRD 10.1) | `packages/engine/src/czml/`, `apps/web/src/globe/sources/` | P6-3, Phase 8 |
| Satellites, orbits, footprints, gateways | `apps/web/src/globe/layers/` | P6-2, P6-4 |
| Shared time scrubber (PRD 9.1) | `apps/web/src/state/time.ts` | P6-3 |
| Level of detail | `apps/web/src/globe/lod.ts` | P6-2 |
| WebGL2 fallback (PRD 13.4) | `apps/web/src/globe/Fallback.tsx` | P6-5 |

## 5. Repository additions

```
apps/web/src/globe/
  loader.ts      dynamic import, idle prefetch, capability probe
  view.tsx       Cesium viewer with deterministic render settings
  sources/       custom data source reading engine positions
  layers/        satellites, orbit rings, footprints, gateways, feeder lines
  lod.ts         culling and simplification above a satellite threshold
  Fallback.tsx   WebGL2 message with the 2D map still working
apps/web/src/state/
  time.ts        epoch, simulated time, play and pause, scrubber binding
packages/engine/src/
  czml/          CZML slices for export only
fixtures/globe/  fixed camera and epoch definitions for pixel gates
```

## 6. Work packages

### W6.1 Loader and capabilities (M)

| Task | Detail |
| --- | --- |
| Dynamic import | Cesium is loaded on first globe open (D45) |
| Idle prefetch | Chunks and imagery metadata after first paint (D45) |
| Capability probe | WebGL2 detection with a clear message (PRD 13.4) |
| Failure mode | A missing imagery bundle throws with the resolved path, never a blank globe |
| Gate | P6-1, P6-5 |

### W6.2 Time authority (S)

| Task | Detail |
| --- | --- |
| Clock | Epoch plus simulated time in one store (D47) |
| Scrubber | Shared control, 24 h default, 72 h in windows mode (PRD 4.5) |
| Sampling | Both views ask the engine for the position at the scrubber instant (D47) |
| Gate | P6-3 |

### W6.3 Satellite rendering (L)

| Task | Detail |
| --- | --- |
| Data source | Custom source with batched typed arrays, positions from the propagator (D46) |
| Footprints | Sampled at 5–10 s cadence, clamped to the ground (D46) |
| Orbit rings | Absolute altitude, per plane (PRD 12.2 altitude mode) |
| Gateways | Markers plus feeder lines to the serving satellite |
| Gate | P6-2 |

### W6.4 Level of detail (M)

| Task | Detail |
| --- | --- |
| Culling | Satellites outside the frustum, and far planes simplified |
| Thresholds | Above 1,000 satellites, footprint outlines replace filled polygons |
| Budget | The frame-rate gate decides, not a fixed rule (PRD 13.1) |
| Gate | P6-2 |

### W6.5 CZML (M)

| Task | Detail |
| --- | --- |
| Scope | Slices for export and interchange, not the render path (D46) |
| Content | Satellites, orbits, footprints, gateways, time span (PRD 10.1) |
| Determinism | Same design gives the same CZML, so Phase 8's KMZ writer can reuse it |
| Gate | P6-3 indirectly; proved by Phase 8 |

### W6.6 Fallback and pixel gates (S)

| Task | Detail |
| --- | --- |
| Fallback | Message plus the working 2D map (PRD 13.4) |
| Deterministic render | Fixed camera and epoch, no atmosphere, starfield or time lighting, warm cache (D48) |
| CI | Software renderer for pixels, reference hardware for frames (D48, D19) |
| Gates | P6-4, P6-5 |

## 7. Gate matrix

| Gate | PRD pass criterion (PRD 14, Phase 6) | Implementation | Source |
| --- | --- | --- | --- |
| P6-1 | Globe is lazy-loaded; initial JavaScript stays ≤ 1.5 MB gzip | Bundle check with the globe excluded, then with it opened (D45) | PRD 13.1 |
| P6-2 | 2,000 satellites animate at ≥ 30 fps | Frame timing on the reference machine (D19, D48) | PRD 13.1 |
| P6-3 | Scrubber sync: globe and map positions match the engine within 1 px at default zoom | One clock, engine sampling, pixel projection check (D47) | PRD 9.1 |
| P6-4 | Globe visual regression within 0.5% of pixels at fixed epochs | Deterministic render on a software renderer (D48) | PRD 14 |
| P6-5 | With WebGL2 disabled: clear message, 2D map fully works | Capability probe and fallback view | PRD 13.4 |

## 8. Budgets

| Budget | Limit | Source |
| --- | --- | --- |
| First load | ≤ 3 s on a 50 Mbps link, globe excluded | PRD 13.1 |
| Initial JavaScript | ≤ 1.5 MB gzip | PRD 13.1 |
| Globe | ≥ 30 fps with 2,000 satellites | PRD 13.1 |
| 2D map with heatmap | ≥ 50 fps while panning and zooming | PRD 13.1 |

## 9. Risks

| Risk | Effect | Control | Source |
| --- | --- | --- | --- |
| Cesium chunk size makes the first globe open slow | Users conclude the globe is broken | Idle prefetch after first paint (D45); the globe is excluded from the first-load budget by PRD 13.1 | PRD 13.1 |
| Frame rate measured on a software renderer misleads | Gate passes or fails for the wrong reason | Frame gates on reference hardware, pixel gates on software (D48) | PRD 13.1 |
| Two clocks create drift | P6-3 fails mysteriously | Single clock in the store (D47) | PRD 9.1 |
| Imagery licence missed | Release blocked late | Recorded in NOTICE with the other data licences | PRD 13.3 |
| CZML reinterpretation drifts from PRD 10.1 | Scope dispute | Raised in section 11 for confirmation | PRD 10.1 |

## 10. Exit checklist

1. P6-1 to P6-5 pass, tagged `@gate-P6`, with evidence in `docs/phase-6-evidence.md`.
2. The globe is optional: with it closed, every earlier gate still passes.
3. D45 to D48 recorded in `docs/decisions.md`.
4. The PRD 10.1 reading in section 3.3 is confirmed or amended.
5. Phase 7 plan reviewed before Phase 7 starts.

## 11. Open questions

| Question | Proposal | Blocks |
| --- | --- | --- |
| Does PRD 10.1 "CZML for time-based data" require CZML on the render path, or is a custom data source with CZML for export acceptable? | Custom source for rendering, CZML for export; confirm | W6.3, W6.5 |
| Which imagery bundle ships? | A low-resolution world imagery set whose licence is recorded in NOTICE | W6.1 |
| Is the globe on by default on capable machines? | Off by default, so the first answer never waits for it | W6.1 |
