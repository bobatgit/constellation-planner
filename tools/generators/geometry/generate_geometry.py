"""Closed-form geometry for the golden values of PRD section 15.3.

Every value here is computed from the PRD section 4.3 and 4.4 formulas with no
external library, so the output is reproducible anywhere and cheap in CI.

Usage:
    python tools/generators/geometry/generate_geometry.py [--out PATH]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path

R_EARTH_KM = 6378.137
MU_KM3_S2 = 398600.4418
C_KM_S = 299792.458
C_M_S = 299792458.0
GEO_ALTITUDE_KM = 35786.0


def nadir_angle_deg(altitude_km: float, elevation_deg: float) -> float:
    """Nadir angle at the satellite for a minimum elevation at the ground."""
    return math.degrees(math.asin(R_EARTH_KM * math.cos(math.radians(elevation_deg)) / (R_EARTH_KM + altitude_km)))


def central_half_angle_deg(altitude_km: float, elevation_deg: float) -> float:
    """Earth central half-angle of the footprint."""
    return 90.0 - elevation_deg - nadir_angle_deg(altitude_km, elevation_deg)


def slant_range_km(altitude_km: float, elevation_deg: float) -> float:
    """Slant range to the satellite at the minimum elevation."""
    ratio = (R_EARTH_KM + altitude_km) / R_EARTH_KM
    return R_EARTH_KM * (math.sqrt(ratio * ratio - math.cos(math.radians(elevation_deg)) ** 2) - math.sin(math.radians(elevation_deg)))


def period_min(altitude_km: float) -> float:
    """Keplerian period of a circular orbit."""
    semi_major = R_EARTH_KM + altitude_km
    return 2.0 * math.pi * math.sqrt(semi_major**3 / MU_KM3_S2) / 60.0


def free_space_loss_db(distance_km: float, frequency_ghz: float) -> float:
    """Free-space loss, PRD section 4.7."""
    distance_m = distance_km * 1000.0
    frequency_hz = frequency_ghz * 1e9
    return 20.0 * math.log10(4.0 * math.pi * distance_m * frequency_hz / C_M_S)


def eclipse_min(altitude_km: float) -> float:
    """Worst-case eclipse duration at beta equal to zero, PRD section 4.9."""
    period_s = period_min(altitude_km) * 60.0
    arg = math.sqrt(altitude_km**2 + 2.0 * R_EARTH_KM * altitude_km) / (R_EARTH_KM + altitude_km)
    return period_s / math.pi * math.acos(arg) / 60.0


def max_doppler_hz(altitude_km: float, frequency_ghz: float) -> float:
    """Maximum Doppler at the horizon for a circular orbit, Earth rotation ignored."""
    semi_major = R_EARTH_KM + altitude_km
    velocity_km_s = math.sqrt(MU_KM3_S2 / semi_major)
    range_rate_m_s = velocity_km_s * R_EARTH_KM / semi_major * 1000.0
    return range_rate_m_s * frequency_ghz * 1e9 / C_M_S


def geo_latitude_limit_deg(elevation_deg: float, slots: int) -> float:
    """Highest latitude still covered by equally spaced GEO slots."""
    half_angle = central_half_angle_deg(GEO_ALTITUDE_KM, elevation_deg)
    worst_longitude = 180.0 / slots
    ratio = math.cos(math.radians(half_angle)) / math.cos(math.radians(worst_longitude))
    return math.degrees(math.acos(ratio))


def polar_streets(altitude_km: float, elevation_deg: float, per_plane: int) -> dict[str, float]:
    """Streets-of-coverage sizing for a near-polar Walker Star, PRD section 4.4."""
    half_angle = central_half_angle_deg(altitude_km, elevation_deg)
    street_half_width = math.degrees(math.acos(math.cos(math.radians(half_angle)) / math.cos(math.pi / per_plane)))
    planes = 1
    while (planes - 1) * (half_angle + street_half_width) + 2.0 * street_half_width < 180.0:
        planes += 1
    return {
        "halfAngleDeg": half_angle,
        "streetHalfWidthDeg": street_half_width,
        "planes": planes,
        "satellites": planes * per_plane,
    }


def equatorial_ring(altitude_km: float, elevation_deg: float, max_latitude_deg: float) -> dict[str, float]:
    """Equatorial ring sizing, PRD section 4.4."""
    half_angle = central_half_angle_deg(altitude_km, elevation_deg)
    step = math.degrees(math.acos(math.cos(math.radians(half_angle)) / math.cos(math.radians(max_latitude_deg))))
    return {"halfAngleDeg": half_angle, "satellites": math.ceil(180.0 / step)}


def build() -> dict[str, object]:
    """Assemble every golden value."""
    leo = 550.0
    return {
        "leoCoverageHalfAngle": {
            "altitudeKm": leo,
            "elevationDeg": 25.0,
            "halfAngleDeg": round(central_half_angle_deg(leo, 25.0), 2),
            "slantRangeKm": round(slant_range_km(leo, 25.0), 1),
        },
        "freeSpaceLoss": {
            "distanceKm": round(slant_range_km(leo, 25.0), 1),
            "frequencyGHz": 12.0,
            "lossDb": round(free_space_loss_db(slant_range_km(leo, 25.0), 12.0), 1),
        },
        "orbitalPeriod": {"altitudeKm": leo, "periodMin": round(period_min(leo), 1)},
        "worstCaseEclipse": {"altitudeKm": leo, "eclipseMin": round(eclipse_min(leo), 1)},
        "maxDoppler": {
            "altitudeKm": leo,
            "frequencyGHz": 2.0,
            "shiftHz": round(max_doppler_hz(leo, 2.0), 0),
        },
        "geoCoverage": {
            "slots": 3,
            "elevationDeg": 10.0,
            "maxLatitudeDeg": round(geo_latitude_limit_deg(10.0, 3), 1),
        },
        "polarStreets": {
            "altitudeKm": 780.0,
            "elevationDeg": 8.2,
            "perPlane": 11,
            **{key: round(value, 1) if isinstance(value, float) else value for key, value in polar_streets(780.0, 8.2, 11).items()},
        },
        "equatorialRing": {
            "altitudeKm": 8062.0,
            "elevationDeg": 10.0,
            "maxLatitudeDeg": 45.0,
            **{key: round(value, 1) if isinstance(value, float) else value for key, value in equatorial_ring(8062.0, 10.0, 45.0).items()},
        },
    }


def canonical(values: dict[str, object]) -> str:
    """Stable JSON text for hashing and diffing."""
    return json.dumps(values, indent=2, sort_keys=True) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("fixtures/geometry/golden-geometry.json"))
    args = parser.parse_args()

    text = canonical(build())
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(text, encoding="utf-8")
    digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
    print(f"golden-geometry.json sha256 {digest}")


if __name__ == "__main__":
    main()
