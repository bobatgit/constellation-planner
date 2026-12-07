# Phase 6 evidence — 3D globe and time

Phase 6 adds the globe, the one clock both views read, the draw budget, and the export format. Two gates are met, one is partly met, and two are blocked on reference machines. The CI line is open for a reason recorded below.

Last updated after `47749c6`. `pnpm verify` green locally at 717 tests plus three expected failures.

## What is built

| Work package | Artifact | Tests |
| --- | --- | --- |
| W6.1 Loader and capabilities | `globe/capabilities.ts` (WebGL2 probe), `globe/loader.ts` (lazy import, imagery probe naming the resolved path) | `capabilities.test.ts` 5, `loader.test.ts` 6 |
| W6.2 Time authority | `time/clock.ts`, `time/clockStore.ts`, `time/Scrubber.tsx`: one offset, span by coverage mode, a control that shows its instant | `clock.test.ts` 8, `clockStore.test.ts` 5, `e2e/time.e2e.spec.ts` 2 |
| W6.3 Satellite rendering | `orbit/positions.ts` (engine), `globe/view.ts` (Cesium viewer, custom entity path) | `positions.test.ts` 6, `e2e/globe.e2e.spec.ts` 2 |
| W6.4 Level of detail | `globe/lod.ts`: pixel size by camera height, even thinning above a 2,000-satellite budget | `lod.test.ts` 7 |
| W6.5 CZML | `packages/exporters/src/czml.ts`: document packet with clock, one packet per satellite | `czml.test.ts` 7 |
| W6.6 Fallback | `globe/GlobePane.tsx`: capability gate, visible message, load error with the resolved path | covered by the e2e above |

## Gate matrix

| Gate | Status | Evidence or missing artefact |
| --- | --- | --- |
| P6-1 | **Met** | The bundle check passes; Cesium builds to its own 1.37 MB gzip chunk and the initial JavaScript is unchanged. A browser test confirms nothing globe-shaped loads before the button is pressed |
| P6-2 | **Blocked on hardware only** | The render path is now a batched `PointPrimitiveCollection` rather than one entity per satellite, with the W6.4 budget thinning it by camera height. 2,000 satellites at 30 fps is measured on the reference machines from D19, which are not available here |
| P6-3 | **Partly met** | Both views now read the same clock: the layer hook subscribes to it, draws satellite points at that instant through the same engine function the globe uses, and starts its ground track at the scrubber time. The 1 px projection comparison is still unmeasured, because it needs both views rendered at a known zoom, which waits on the pixel harness below |
| P6-4 | **Blocked** | The visual regression needs a deterministic software-renderer baseline produced on the reference machine, D48 |
| P6-5 | **Met for the globe, blocked for the map** | The probe explains itself and the globe chunk is never fetched; a browser test removes WebGL2 before any script runs and proves the message appears and the page does not throw. The map half cannot be met: MapLibre GL JS v6 requires WebGL2 and throws without it, which is a specification conflict recorded as D80 |

## The CI line was open, and is now green

CI stopped creating workflow runs for pushes to `main` at 19:19 UTC on 7 December 2026. `cd48b80` produced a run that ended in `startup_failure` and could not be retried; the commits after it produced no run at all. Workflows are active, Actions is enabled, the repository is public, and githubstatus.com shows all systems operational. A comment-only change to the workflow forced a re-registration and changed nothing.

This was recorded in `docs/user-inputs-needed-v1.md` with what was tried, including the minimal probe workflow that produced no run at all and so proved the fault was repository- or platform-wide rather than a workflow bug.

**Resolved on its own.** Runs resumed without a repository change: `b793d53` is green with all seven jobs, as are the commits just before it. The probe workflow was removed and the entry is marked resolved.

## Decisions this phase added

| Decision | Content |
| --- | --- |
| D45 | Cesium is dynamically imported on first globe open; the dependency is now installed and the chunk is lazy |
| D46 | The render path is a batched point primitive filled from engine positions, not one entity per satellite; CZML is the export and interchange format, which is why the writer lives in `@cp/exporters` |
| D47 | One clock in the store; both views sample the engine at the scrubber instant, which is now literally one function |
| D48 | Pixel gates run on a deterministic software renderer and frame-rate gates on the reference machines |

## Deliberately not done

- **No bundled imagery for the globe.** The viewer starts with a plain surface rather than a Cesium ion token, because PRD 10.1 forbids the token and the imagery assets are not in the repository. This is a recorded data gap, not a hidden default.
- **No pixel baseline.** A baseline made on this machine would encode this machine's renderer, which is exactly what D48 says not to do.
- **No frame-rate claim.** The budget is implemented; the measurement belongs on the reference hardware.

## The review's four blocking findings

| Finding | What was wrong | Disposition |
| --- | --- | --- |
| P6-3 rested on one view | The map never imported the clock and drew a ground track at a fixed epoch, so nothing on it moved when the scrubber did | The layer hook reads the clock, draws satellites at that instant, and starts its track there; three tests cover the collection and the browser test still passes |
| P6-5 could not hold as written | MapLibre GL JS v6 requires WebGL2, so disabling it left an unhandled rejection and an empty pane | Map creation is wrapped and explains itself; a browser test removes WebGL2 before any script runs. The library conflict is D80 and the product choice is recorded |
| D46 described a render path that is not implemented | The viewer adds one Cesium entity per satellite, not a batched typed-array data source, so P6-2 is blocked on the path as well as on hardware | D46 now says what is implemented, what is missing, and that the batched path is the artefact |
| D45 to D48 were never in this file | They lived only in the plan, which its own exit checklist forbids | All four are recorded, with D46 and D47 corrected rather than copied |
