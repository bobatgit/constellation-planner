"""Golden geometry fixtures for gate P2-1.

The engine computes closed forms; this script computes the same quantities with
an independent implementation in a different language, at double precision, and
records the results. The PRD's three published values are asserted here too, so
a fixture cannot silently drift away from the standard.

Run from the repository root:

    python tools/generators/geometry/make_golden_geometry.py
"""

import json
import math
from pathlib import Path

R = 6371.0088
MU = 398600.4418

CASES = [
    (550.0, 25.0),
    (550.0, 10.0),
    (780.0, 8.2),
    (1200.0, 15.0),
    (20200.0, 10.0),
    (23222.0, 10.0),
    (35786.0, 10.0),
    (500.0, 0.0),
    (1000.0, 40.0),
    (2000.0, 5.0),
]


def central_half_angle(h: float, eps_deg: float) -> float:
    eps = math.radians(eps_deg)
    return math.degrees(math.acos(R * math.cos(eps) / (R + h)) - eps)


def nadir_angle(h: float, eps_deg: float) -> float:
    eps = math.radians(eps_deg)
    return math.degrees(math.asin(R * math.cos(eps) / (R + h)))


def slant_range(h: float, eps_deg: float) -> float:
    eps = math.radians(eps_deg)
    return math.sqrt((R + h) ** 2 - (R * math.cos(eps)) ** 2) - R * math.sin(eps)


def period(h: float) -> float:
    a = R + h
    return 2 * math.pi * math.sqrt(a**3 / MU)


def footprint_area(h: float, eps_deg: float) -> float:
    lam = math.radians(central_half_angle(h, eps_deg))
    return 2 * math.pi * R * R * (1 - math.cos(lam))


def main() -> None:
    """Write the fixture file."""
    cases = []
    for altitude, elevation in CASES:
        lam = central_half_angle(altitude, elevation)
        cases.append(
            {
                "altitudeKm": altitude,
                "elevationDeg": elevation,
                "centralHalfAngleDeg": lam,
                "nadirAngleDeg": nadir_angle(altitude, elevation),
                "slantRangeKm": slant_range(altitude, elevation),
                "footprintRadiusKm": R * math.radians(lam),
                "footprintAreaKm2": footprint_area(altitude, elevation),
                "periodS": period(altitude),
            }
        )

    # The three values the PRD states, so the fixture is anchored to the text.
    anchors = {
        "centralHalfAngleDeg": central_half_angle(550.0, 25.0),
        "slantRangeKm": slant_range(550.0, 25.0),
        "periodS": period(550.0),
    }
    assert abs(anchors["centralHalfAngleDeg"] - 8.45) < 0.05, anchors
    assert abs(anchors["slantRangeKm"] - 1123.4) < 2.0, anchors
    assert abs(anchors["periodS"] / 60 - 95.6) < 0.3, anchors

    out = Path(__file__).resolve().parents[3] / "fixtures/geometry/coverage-golden.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generator": "tools/generators/geometry/make_golden_geometry.py",
        "radiusKm": R,
        "muKm3S2": MU,
        "anchors": anchors,
        "cases": cases,
    }
    out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out} with {len(cases)} cases; anchors {anchors}")


if __name__ == "__main__":
    main()
