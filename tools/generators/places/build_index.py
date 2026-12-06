#!/usr/bin/env python3
"""Build the place-name index from GeoNames.

Deferred job: downloads the GeoNames dump, keeps places with population 1,000 or
more in every available language, and writes a SQLite FTS5 index.

Usage:
    python tools/generators/places/build_index.py --download allCountries.zip --out data/places.sqlite
    python tools/generators/places/build_index.py --dry-run
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import sqlite3
import zipfile
from pathlib import Path

EXPECTED = "170,391 places, 8.0 MB gzip source, minutes to build"
MIN_POPULATION = 1000
COLUMNS = ("geonameid", "name", "asciiname", "alternatenames", "latitude", "longitude", "feature class", "feature code", "country code", "population")


def sha256_of(path: Path, chunk: int = 1 << 20) -> str:
    """Hash a file without loading it into memory."""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while block := handle.read(chunk):
            digest.update(block)
    return digest.hexdigest()


def build(source: Path, out: Path) -> int:
    """Build the index and return the row count."""
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists():
        out.unlink()
    connection = sqlite3.connect(out)
    try:
        connection.execute(
            "CREATE VIRTUAL TABLE places USING fts5(name, asciiname, alternatenames, lat UNINDEXED, lon UNINDEXED, country UNINDEXED, population UNINDEXED)"
        )
        rows = 0
        with zipfile.ZipFile(source) as archive:
            member = next(name for name in archive.namelist() if name.endswith(".txt"))
            with archive.open(member) as handle:
                reader = csv.reader(io.TextIOWrapper(handle, encoding="utf-8"), delimiter="\t", quoting=csv.QUOTE_NONE)
                for row in reader:
                    if len(row) < 19 or not row[14].isdigit():
                        continue
                    population = int(row[14])
                    if population < MIN_POPULATION:
                        continue
                    connection.execute(
                        "INSERT INTO places VALUES (?, ?, ?, ?, ?, ?, ?)",
                        (row[1], row[2], row[3].replace(",", " "), row[4], row[5], row[8], population),
                    )
                    rows += 1
        connection.commit()
        return rows
    finally:
        connection.close()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--download", type=Path, help="GeoNames allCountries.zip")
    parser.add_argument("--out", type=Path, default=Path("data/places.sqlite"))
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    if args.dry_run or args.download is None:
        print(f"build {args.out} from GeoNames with population >= {MIN_POPULATION}; expected {EXPECTED}")
        return

    rows = build(args.download, args.out)
    print(f"{args.out} {rows} places {args.out.stat().st_size} bytes sha256 {sha256_of(args.out)}")


if __name__ == "__main__":
    main()
