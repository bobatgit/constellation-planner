"""Coverage statistics oracle for gate P2-6.

This is an independent implementation of the evaluation machinery: closed-form
circular propagation with J2 secular drift, azimuth-free elevation, and gap
counting over a fixed time step. It deliberately shares no code with the engine,
so a mistake in the engine's grid handling, elevation formula or gap counting
shows up as a difference.

Both sides use the same propagation model, so this checks the statistics and not
the propagator itself: gate P2-5 covers the model against numerical integration.

Run from the repository root:

    python tools/generators/geometry/make_coverage_oracle.py
"""

import json
import math
from pathlib import Path

R = 6371.0088
MU = 398600.4418
J2 = 1.08263e-3
EPOCH = 1_797_000_000
STEP_S = 30
SPAN_S = 86_400

SCENARIOS = [
    # (name, altitude km, inclination deg, planes, per plane, phasing, elevation deg,
    #  sample points)
    ("polar-780", 780.0, 86.4, 6, 11, 1, 8.2, [(0, 80), (90, 60), (180, 0), (270, -60)]),
    ("polar-550", 550.0, 86.4, 6, 8, 1, 10.0, [(0, 75), (120, 45), (240, -45)]),
    ("mid-1200", 1200.0, 53.0, 8, 6, 2, 10.0, [(8, 47), (-70, -30), (150, 20)]),
    ("mid-2000", 2000.0, 55.0, 6, 6, 1, 15.0, [(0, 50), (100, -50), (200, 10)]),
    ("geo-ring", 35_786.0, 0.0, 1, 6, 0, 10.0, [(0, 0), (60, 20), (240, -20)]),
    ("leo-500", 500.0, 60.0, 4, 4, 1, 10.0, [(0, 60), (180, -60), (90, 0)]),
    ("sun-sync", 700.0, 98.0, 4, 5, 1, 5.0, [(0, 70), (90, 0), (180, -70)]),
    ("high-20200", 20_200.0, 56.0, 3, 4, 1, 10.0, [(0, 56), (90, 0), (180, -56)]),
    ("equatorial-low", 1000.0, 0.0, 1, 8, 0, 10.0, [(0, 0), (120, 0), (240, 0)]),
    ("mixed-polar", 900.0, 88.0, 3, 9, 1, 8.0, [(45, 85), (135, 40), (225, -40), (315, -85)]),
]


def ecef(lat_deg: float, lon_deg: float, height_km: float = 0.0):
    """Ground point on the WGS-84 ellipsoid, as PRD 4.5 requires."""
    semi_major = 6378.137
    flattening = 1 / 298.257223563
    e2 = 2 * flattening - flattening * flattening
    lat = math.radians(lat_deg)
    lon = math.radians(lon_deg)
    sin_lat = math.sin(lat)
    n = semi_major / math.sqrt(1 - e2 * sin_lat * sin_lat)
    horizontal = (n + height_km) * math.cos(lat)
    return [
        horizontal * math.cos(lon),
        horizontal * math.sin(lon),
        (n * (1 - e2) + height_km) * sin_lat,
    ]


def gmst(unix_seconds: float) -> float:
    julian = unix_seconds / 86400.0 + 2440587.5
    centuries = (julian - 2451545.0) / 36525.0
    degrees = (
        280.46061837
        + 360.98564736629 * (julian - 2451545.0)
        + 0.000387933 * centuries * centuries
        - centuries**3 / 38710000.0
    )
    return math.radians(degrees % 360.0)


def j2_rates(altitude_km: float, inclination_deg: float):
    semi = R + altitude_km
    n = math.sqrt(MU / semi**3)
    factor = 1.5 * J2 * (R / semi) ** 2
    cos_i = math.cos(math.radians(inclination_deg))
    return -factor * n * cos_i, n * (1 + factor * (4 * cos_i * cos_i - 1))


def satellite_positions(satellites, elapsed_s: float):
    positions = []
    for satellite in satellites:
        raan_dot, u_dot = j2_rates(satellite["altitudeKm"], satellite["inclinationDeg"])
        raan = math.radians(satellite["raanDeg"]) + raan_dot * elapsed_s
        u = math.radians(satellite["argLatDeg"]) + u_dot * elapsed_s
        inc = math.radians(satellite["inclinationDeg"])
        radius = R + satellite["altitudeKm"]
        cos_u, sin_u = math.cos(u), math.sin(u)
        cos_o, sin_o = math.cos(raan), math.sin(raan)
        eci = [
            radius * (cos_o * cos_u - sin_o * sin_u * math.cos(inc)),
            radius * (sin_o * cos_u + cos_o * sin_u * math.cos(inc)),
            radius * sin_u * math.sin(inc),
        ]
        theta = gmst(EPOCH + elapsed_s)
        cos_t, sin_t = math.cos(theta), math.sin(theta)
        positions.append([eci[0] * cos_t + eci[1] * sin_t, -eci[0] * sin_t + eci[1] * cos_t, eci[2]])
    return positions


def elevation_deg(satellite, ground) -> float:
    delta = [satellite[i] - ground[i] for i in range(3)]
    rng = math.sqrt(sum(component * component for component in delta))
    up = math.sqrt(sum(component * component for component in ground))
    if rng == 0 or up == 0:
        return 90.0
    sine = sum(delta[i] * ground[i] for i in range(3)) / (rng * up)
    return math.degrees(math.asin(max(-1.0, min(1.0, sine))))


def build_satellites(altitude, inclination, planes, per_plane, phasing):
    satellites = []
    for plane in range(planes):
        for slot in range(per_plane):
            satellites.append(
                {
                    "altitudeKm": altitude,
                    "inclinationDeg": inclination,
                    "raanDeg": 360.0 / planes * plane,
                    "argLatDeg": 360.0 / per_plane * slot + 360.0 / (planes * per_plane) * phasing * plane,
                }
            )
    return satellites


def statistics(satellites, points, elevation_mask):
    steps = SPAN_S // STEP_S + 1
    results = []
    for point in points:
        ground = ecef(point[1], point[0])
        covered = 0
        longest = 0
        run = 0
        for step in range(steps):
            positions = satellite_positions(satellites, step * STEP_S)
            in_view = sum(1 for position in positions if elevation_deg(position, ground) >= elevation_mask)
            if in_view > 0:
                covered += 1
                run = 0
            else:
                run += 1
                longest = max(longest, run)
        results.append(
            {
                "lon": point[0],
                "lat": point[1],
                "coveredFraction": covered / steps if steps else 0.0,
                "maxGapS": SPAN_S if covered == 0 else longest * STEP_S,
            }
        )
    return results


def main() -> None:
    cases = []
    for name, altitude, inclination, planes, per_plane, phasing, elevation, points in SCENARIOS:
        satellites = build_satellites(altitude, inclination, planes, per_plane, phasing)
        cases.append(
            {
                "name": name,
                "altitudeKm": altitude,
                "inclinationDeg": inclination,
                "planes": planes,
                "perPlane": per_plane,
                "phasing": phasing,
                "minElevationDeg": elevation,
                "points": [{"lon": lon, "lat": lat} for lon, lat in points],
                "results": statistics(satellites, points, elevation),
            }
        )

    out = Path(__file__).resolve().parents[3] / "fixtures/geometry/coverage-oracle.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generator": "tools/generators/geometry/make_coverage_oracle.py",
        "note": "Independent implementation of the same closed-form model.",
        "stepS": STEP_S,
        "spanS": SPAN_S,
        "epochUnixSeconds": EPOCH,
        "cases": cases,
    }
    out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out} with {len(cases)} scenarios")


if __name__ == "__main__":
    main()
