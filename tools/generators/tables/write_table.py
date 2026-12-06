#!/usr/bin/env python3
"""Write CBT1 table files, per decision D5 in docs/decisions.md.

The format keeps a JSON header in front of a flat little-endian payload so the
TypeScript loader and the future Rust engine read the same bytes without a
parser library.

Usage:
    python tools/generators/tables/write_table.py --out fixtures/tables
"""

from __future__ import annotations

import argparse
import hashlib
import json
import struct
from pathlib import Path

MAGIC = b"CBT1"
FORMAT_VERSION = 1
HEADER_OFFSET = 12


def write_table(path: Path, header: dict[str, object], payload: bytes) -> dict[str, object]:
    """Write one table file and return the complete header."""
    checksum = hashlib.sha256(payload).hexdigest()
    complete = {**header, "checksumSha256": checksum}
    header_bytes = json.dumps(complete, sort_keys=True, separators=(",", ":")).encode("utf-8")
    body = MAGIC + struct.pack("<II", len(header_bytes), FORMAT_VERSION) + header_bytes + payload
    path.write_bytes(body)
    return complete


def write_manifest(path: Path, tables: dict[str, dict[str, object]]) -> None:
    """Write the manifest that lists every table."""
    path.write_text(json.dumps({"schemaVersion": 1, "tables": tables}, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def constants_payload() -> bytes:
    """Four WGS-84 and physics constants as float64 little-endian."""
    values = (6378.137, 398600.4418, 1.08263e-3, 299792.458)
    return struct.pack("<4d", *values)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("fixtures/tables"), help="output directory")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    payload = constants_payload()
    header = {
        "id": "sample.constants",
        "version": "1.0.0",
        "source": "WGS-84 and CODATA constants, sample for the P0-5 test",
        "generatorCommit": "0000000",
        "rows": 4,
        "dtype": "f64",
        "layout": "earthRadiusKm,muKm3S2,j2,cKmS",
    }
    complete = write_table(args.out / "sample-table.bin", header, payload)
    write_manifest(
        args.out / "manifest.json",
        {
            "sample.constants": {
                "version": complete["version"],
                "checksumSha256": complete["checksumSha256"],
                "dtype": complete["dtype"],
                "rows": complete["rows"],
                "source": complete["source"],
            }
        },
    )
    print(f"sample-table.bin {len(payload)} byte payload, sha256 {complete['checksumSha256']}")


if __name__ == "__main__":
    main()
