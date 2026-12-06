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

## Rules

- Never commit either output; `.gitignore` covers `data/` and `*.pmtiles`.
- Record the date, size and checksum of each build.
- A checksum change is expected when the source is refreshed; a checksum change without a source refresh means something else changed.
