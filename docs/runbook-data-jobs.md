# Data jobs runbook

Two data sets are large and slow. They are **not** built in CI and **not** committed. This page records how to rebuild each one, what to expect, and how to record the result.

Both scripts print the output size and SHA-256 when they finish. Record that line in the change note for the build. `--dry-run` prints the plan without touching the network or the disk.

## 1. Base map cut

| Item | Value |
| --- | --- |
| Script | `tools/generators/map/cut_pmtiles.py` |
| Source | OpenFreeMap weekly planet download, `.pmtiles` |
| Output | `data/tiles/world-z12-<date>.pmtiles` |
| Expected size | 10–20 GB |
| Expected time | Several hours |
| Disk | 50 GB free during the cut |
| Needs | The `pmtiles` CLI, installed separately |
| Checksum | SHA-256 printed by the script, kept in the release note |

```bash
python tools/generators/map/cut_pmtiles.py --dry-run
python tools/generators/map/cut_pmtiles.py --source planet.pmtiles --out data/tiles/world-z12-2026-12-06.pmtiles
```

The file is served by the relay under `/data/`. The HTTP range support is what makes PMTiles work, and the container job checks it (gate P0-1). Refresh is quarterly, by hand.

## 2. Place-name index

| Item | Value |
| --- | --- |
| Script | `tools/generators/places/build_index.py` |
| Source | GeoNames `allCountries.zip` |
| Output | `data/places.sqlite` |
| Expected size | 170,391 places from an 8.0 MB gzip source |
| Expected time | Minutes |
| Checksum | SHA-256 printed by the script |

```bash
python tools/generators/places/build_index.py --dry-run
python tools/generators/places/build_index.py --download allCountries.zip --out data/places.sqlite
```

The index keeps places with population 1,000 or more, with local names and alternate names, in a SQLite FTS5 table. Phase 1 adds the type-ahead endpoint on top of it.

## 3. Test extract committed to the repository (D21)

The repository carries one small public extract so the map works offline in CI and on a fresh clone. It is the only map data that may be committed, and `.gitignore` exempts it explicitly.

| Item | Value |
| --- | --- |
| Tool | `pmtiles` CLI (go-pmtiles), installed separately |
| Source | Protomaps daily build, `https://build.protomaps.com/<YYYYMMDD>.pmtiles` |
| Output | `apps/web/public/maps/zurich.pmtiles` |
| Size | 3.3 MB |
| Coverage | 0.3° × 0.2° around Zürich, zooms 0–12 |

```bash
pmtiles extract https://build.protomaps.com/20261206.pmtiles apps/web/public/maps/zurich.pmtiles \
  --bbox=8.45,47.30,8.75,47.50 --maxzoom=12
```

Regenerate it when the style needs newer data, and record the new size in the change note. The style and the gates do not depend on which area the extract covers.

## 4. Small fixtures for tests

These are small enough to commit and are rebuilt by hand when their source changes.

| Fixture | Builder | Output |
| --- | --- | --- |
| Area fixtures for P1-1 | `python tools/generators/geometry/make_area_fixtures.py` | `fixtures/geometry/areas.json` |
| Place index for tests | `node tools/generators/places/make_test_index.mjs` | `fixtures/places/test.sqlite`, 115 name rows |
| Sixty paste strings for P1-9 | `node tools/generators/paste/make_golden.mjs` | `fixtures/paste/golden.json` |

Each builder prints what it wrote. The expected values in these fixtures come from the coordinate or the reference library that produced the string, never from a number typed by hand.

## 5. Walker atlas slice

The atlas answers one question per row: for this many satellites in this plane
split at this inclination, how large a footprint keeps N in view over a latitude
bin? The full PRD table covers totals 1–300, which is a data job; a committed
slice keeps the pipeline honest.

| Item | Value |
| --- | --- |
| Builder | `packages/engine/src/orbit/atlas-generate.test.ts` with `ATLAS_BUILD=1` |
| Wrapper | `node tools/scripts/build-atlas.mjs` |
| Output | `fixtures/atlas/walker-atlas-v1.cbt1` plus `.manifest.json` |
| Sampling | five latitudes per bin, twelve longitudes, one hour at a 120 s step |
| Expected time | Several minutes, because each row scans half-angles |

The manifest carries the row count, byte size, SHA-256 and the sampling used. The
normal test run decodes the committed table and checks its checksum; it does not
rebuild it.

**A row must survive verification before it ships, and two tables have not.**
`atlas-verify.test.ts` re-evaluates fifty rows on a different lattice — offset in
latitude and longitude from the builder's — and asserts the in-view promise.

The first table, decided on four instants, failed 50 of 50 rows. The second used a
dense block sampler and failed 5 of 50 on the points *between* its longitudes: a
plane gap about 15° wide falls between samples every 30°. Both were deleted.

**The lesson is about method, not density.** Sampling cannot support an
"everywhere in the bin" promise; the PRD section 4.4 size comes from the
streets-of-coverage and ring criteria, which are geometric rather than sampled. A
future atlas should be built from those criteria, and the sampler should be the
independent check on the result, not the thing that decides it.

## Rules

- Never commit either output; `.gitignore` covers `data/` and `*.pmtiles`.
- Record the date, size and checksum of each build.
- A checksum change is expected when the source is refreshed; a checksum change without a source refresh means something else changed.

## The base map

The app ships a world extract at zoom 0-5, committed as `apps/web/public/maps/world-z5.pmtiles` (54.1 MB, SHA-256 `f24f72e50839dbbc6b2f13464d1f8d332974a1dafda92bba2bd13a22004a9de1`). See D81.

To rebuild it, or to cut deeper:

```bash
# the pmtiles CLI, once: https://github.com/protomaps/go-pmtiles/releases
pnpm maps:world        # zoom 5, about 54 MB
pnpm maps:world 7      # deeper, larger
```

The script cuts only the tiles it needs, over HTTP range requests, so it takes seconds rather than downloading the planet. It prints the size and checksum to record in D81.

The PRD's full zoom 0-12 cut is a separate, deferred job: `tools/generators/map/cut_pmtiles.py`, 10-20 GB, several hours, 50 GB free disk.

Because `MapView` reads the deepest zoom from the archive header, replacing the file with a deeper cut needs no code change. The e2e ladder in `e2e/map.e2e.spec.ts` steps through zooms the current archive holds, so a deeper cut also needs that ladder widened.
