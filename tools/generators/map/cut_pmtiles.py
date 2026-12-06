#!/usr/bin/env python3
"""Cut the zoom 0-12 PMTiles base map from the OpenFreeMap weekly planet.

Deferred job: several hours and 10-20 GB, so it never runs in CI. It prints the
output size and SHA-256 so the result can be recorded and compared next quarter.

Usage:
    python tools/generators/map/cut_pmtiles.py --source planet.pmtiles --out data/tiles/world-z12-<date>.pmtiles
    python tools/generators/map/cut_pmtiles.py --help
"""

from __future__ import annotations

import argparse
import hashlib
import shutil
import subprocess
from pathlib import Path

EXPECTED = "10-20 GB, several hours, 50 GB free disk"


def sha256_of(path: Path, chunk: int = 1 << 20) -> str:
    """Hash a file without loading it into memory."""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while block := handle.read(chunk):
            digest.update(block)
    return digest.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source", type=Path, help="OpenFreeMap planet .pmtiles file")
    parser.add_argument("--out", type=Path, help="output .pmtiles path, dated")
    parser.add_argument("--max-zoom", type=int, default=12)
    parser.add_argument("--dry-run", action="store_true", help="print the plan and stop")
    args = parser.parse_args()

    plan = f"cut {args.source} to zoom {args.max_zoom} into {args.out}; expected {EXPECTED}"
    if args.dry_run or args.source is None or args.out is None:
        print(plan)
        return

    if shutil.which("pmtiles") is None:
        raise SystemExit("pmtiles CLI not found: install it and rerun, or use --dry-run")

    args.out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["pmtiles", "extract", str(args.source), str(args.out), f"--maxzoom={args.max_zoom}"],
        check=True,
    )
    size = args.out.stat().st_size
    print(f"{args.out} {size} bytes sha256 {sha256_of(args.out)}")


if __name__ == "__main__":
    main()
