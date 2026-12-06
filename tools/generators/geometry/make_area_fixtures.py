"""Independent area fixtures for gate P1-1.

The engine uses closed-form spherical formulas. This script computes the same
areas by numerical integration on a fine latitude/longitude grid, so the two
agree only if the formulas are right. Run from the repository root:

    python tools/generators/geometry/make_area_fixtures.py

Output: fixtures/geometry/areas.json
"""

import json
import math
from pathlib import Path

R = 6371.0088
DEG = math.pi / 180
STEP = 0.02


def cell_area(lat_lo: float, lat_hi: float, dlon_deg: float) -> float:
    """Area of one grid cell on the sphere."""
    return R * R * dlon_deg * DEG * (math.sin(lat_hi * DEG) - math.sin(lat_lo * DEG))


def dist_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Great-circle distance."""
    h = (
        math.sin((b[1] - a[1]) * DEG / 2) ** 2
        + math.cos(a[1] * DEG) * math.cos(b[1] * DEG) * math.sin((b[0] - a[0]) * DEG / 2) ** 2
    )
    return 2 * R * math.asin(min(1.0, math.sqrt(h)))


def point_seg_km(p: tuple[float, float], a: tuple[float, float], b: tuple[float, float]) -> float:
    """Distance from a point to a segment, planar in an equal-angle frame."""
    scale = math.cos(p[1] * DEG)
    ax, ay = (a[0] - p[0]) * scale, a[1] - p[1]
    bx, by = (b[0] - p[0]) * scale, b[1] - p[1]
    dx, dy = bx - ax, by - ay
    denom = dx * dx + dy * dy
    t = 0.0 if denom == 0 else max(0.0, min(1.0, -(ax * dx + ay * dy) / denom))
    return math.hypot(ax + t * dx, ay + t * dy) * 111.195


def integrate(bounds: tuple[float, float, float, float], inside) -> float:
    """Sum cell areas where the predicate is true."""
    lon0, lat0, lon1, lat1 = bounds
    total = 0.0
    lat = lat0
    while lat < lat1:
        lon = lon0
        while lon < lon1:
            if inside((lon + STEP / 2, lat + STEP / 2)):
                total += cell_area(lat, lat + STEP, STEP)
            lon += STEP
        lat += STEP
    return total


def cap(r_km: float, center: tuple[float, float]) -> float:
    """Spherical cap, integrated over a box large enough in both directions."""
    dlat = r_km / 111.195 * 1.3
    dlon = dlat / math.cos(center[1] * DEG)
    box = (center[0] - dlon, center[1] - dlat, center[0] + dlon, center[1] + dlat)
    return integrate(box, lambda p: dist_km(p, center) <= r_km)


def corridor(path, half_km: float) -> float:
    """Buffered polyline."""
    lons = [p[0] for p in path]
    lats = [p[1] for p in path]
    pad_lat = half_km / 111.195 * 1.6
    pad_lon = pad_lat / math.cos(max(abs(value) for value in lats) * DEG)
    box = (min(lons) - pad_lon, min(lats) - pad_lat, max(lons) + pad_lon, max(lats) + pad_lat)

    def inside(p) -> bool:
        return any(point_seg_km(p, path[i], path[i + 1]) <= half_km for i in range(len(path) - 1))

    return integrate(box, inside)


def polygon(ring) -> float:
    """Ray-cast fill of a lon/lat ring."""
    lons = [p[0] for p in ring]
    lats = [p[1] for p in ring]

    def inside(p) -> bool:
        x, y = p
        hit = False
        for i in range(len(ring)):
            x1, y1 = ring[i]
            x2, y2 = ring[(i + 1) % len(ring)]
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                hit = not hit
        return hit

    return integrate((min(lons), min(lats), max(lons), max(lats)), inside)


def main() -> None:
    """Write the fixture file."""
    cases = []
    for radius in (100.0, 500.0, 1000.0):
        area = cap(radius, (8.6, 47.37))
        analytic = 2 * math.pi * R * R * (1 - math.cos(radius / R))
        cases.append(
            {
                "kind": "cap",
                "radiusKm": radius,
                "numericKm2": round(area, 1),
                "analyticKm2": round(analytic, 1),
                "relDiff": round(abs(area - analytic) / analytic, 5),
            }
        )

    corridors = (
        ("equator-east-west", [(0.0, 0.0), (10.0, 0.0)], 100.0),
        ("mid-latitude-diagonal", [(6.0, 45.0), (8.0, 47.0)], 50.0),
        ("meridian", [(8.6, 46.0), (8.6, 48.0)], 150.0),
    )
    for name, path, half in corridors:
        area = corridor(path, half)
        length = sum(dist_km(path[i], path[i + 1]) for i in range(len(path) - 1))
        analytic = 2 * half * length + math.pi * half**2
        # The engine and the schema use the full corridor width, so half of it
        # is the buffer. Both are recorded, and widthKm is the full width.
        cases.append(
            {
                "kind": "corridor",
                "name": name,
                "path": path,
                "widthKm": half * 2,
                "halfWidthKm": half,
                "numericKm2": round(area, 1),
                "analyticKm2": round(analytic, 1),
                "relDiff": round(abs(area - analytic) / analytic, 5),
            }
        )

    polygons = (
        ("one-degree-square", [(8.0, 47.0), (9.0, 47.0), (9.0, 48.0), (8.0, 48.0)]),
        ("small-triangle", [(8.0, 47.0), (9.0, 47.0), (8.5, 47.8)]),
    )
    for name, ring in polygons:
        cases.append({"kind": "polygon", "name": name, "ring": ring, "numericKm2": round(polygon(ring), 1)})

    out = Path(__file__).resolve().parents[3] / "fixtures/geometry/areas.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {"generator": "tools/generators/geometry/make_area_fixtures.py", "stepDeg": STEP, "cases": cases}
    out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out} with {len(cases)} cases")


if __name__ == "__main__":
    main()
