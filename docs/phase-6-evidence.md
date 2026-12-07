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
| P6-2 | **Blocked** | 2,000 satellites at 30 fps is measured on the reference machines from D19, which are not available here. The draw budget that makes it plausible is implemented and tested |
| P6-3 | **Partly met** | One clock, one offset, and both views sample the same engine function. The 1 px projection comparison needs both views rendered at a known zoom, which needs the pixel harness below |
| P6-4 | **Blocked** | The visual regression needs a deterministic software-renderer baseline produced on the reference machine, D48 |
| P6-5 | **Met** | The probe reports the message instead of a blank canvas, the globe chunk is never fetched in that case, and a browser test asserts the 2D map still works |

## The CI line is open

CI stopped creating workflow runs for pushes to `main` at 19:19 UTC on 7 December 2026. `cd48b80` produced a run that ended in `startup_failure` and could not be retried; the commits after it produced no run at all. Workflows are active, Actions is enabled, the repository is public, and githubstatus.com shows all systems operational. A comment-only change to the workflow forced a re-registration and changed nothing.

This is recorded in `docs/user-inputs-needed-v1.md` with what was tried. Until it is resolved, every push is verified locally with `pnpm verify` and the CI line of each phase stays open rather than being claimed green.

## Decisions this phase added

| Decision | Content |
| --- | --- |
| D45 | Cesium is dynamically imported on first globe open; the dependency is now installed and the chunk is lazy |
| D46 | The render path is a custom entity data source; CZML is the export and interchange format, which is why the writer lives in `@cp/exporters` |
| D47 | One clock in the store; both views sample the engine at the scrubber instant, which is now literally one function |
| D48 | Pixel gates run on a deterministic software renderer and frame-rate gates on the reference machines |

## Deliberately not done

- **No bundled imagery for the globe.** The viewer starts with a plain surface rather than a Cesium ion token, because PRD 10.1 forbids the token and the imagery assets are not in the repository. This is a recorded data gap, not a hidden default.
- **No pixel baseline.** A baseline made on this machine would encode this machine's renderer, which is exactly what D48 says not to do.
- **No frame-rate claim.** The budget is implemented; the measurement belongs on the reference hardware.
