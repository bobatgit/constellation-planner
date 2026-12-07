"""Crossing-interval oracle for gate P2-5.

The previous phase measurement used the osculating node as its reference, which
the reviewer warned could inject node oscillation into the rate. This measures the
period from equator crossings instead: only the sign of z and the crossing time
are used, so no reference direction can bias it.

Run from the repository root:

    python tools/generators/geometry/make_oracle_period.py
"""

import json
import math
from pathlib import Path

R = 6371.0088
MU = 398600.4418
J2 = 1.08263e-3
STEP_S = 2.0
SPAN_S = 172_800.0  # two days, so the mean period averages many revolutions

ORBITS = [
    ("LEO", 550.0, 53.0),
    ("MEO", 23_222.0, 56.0),
    ("GEO", 35_786.0, 5.0),
]


def initial_state(altitude_km: float, inclination_deg: float, raan_deg: float = 30.0):
    radius = R + altitude_km
    inc = math.radians(inclination_deg)
    raan = math.radians(raan_deg)
    cos_i = math.cos(inc)
    cos_o, sin_o = math.cos(raan), math.sin(raan)
    position = [radius * cos_o, radius * sin_o, 0.01]
    speed = math.sqrt(MU / radius)
    velocity = [-sin_o * cos_i * speed, cos_o * cos_i * speed, math.sin(inc) * speed]
    return position, velocity


def acceleration(position):
    x, y, z = position
    radius = math.sqrt(x * x + y * y + z * z)
    mu_over_r3 = MU / radius**3
    factor = 1.5 * J2 * MU * R * R / radius**5
    z2 = (z * z) / (radius * radius)
    return [
        -mu_over_r3 * x + factor * x * (5 * z2 - 1),
        -mu_over_r3 * y + factor * y * (5 * z2 - 1),
        -mu_over_r3 * z + factor * z * (5 * z2 - 3),
    ]


def step(position, velocity, h):
    k1v = acceleration(position)
    k1p = velocity
    p2 = [position[i] + 0.5 * h * k1p[i] for i in range(3)]
    v2 = [velocity[i] + 0.5 * h * k1v[i] for i in range(3)]
    k2v = acceleration(p2)
    k2p = v2
    p3 = [position[i] + 0.5 * h * k2p[i] for i in range(3)]
    v3 = [velocity[i] + 0.5 * h * k2v[i] for i in range(3)]
    k3v = acceleration(p3)
    k3p = v3
    p4 = [position[i] + h * k3p[i] for i in range(3)]
    v4 = [velocity[i] + h * k3v[i] for i in range(3)]
    k4v = acceleration(p4)
    k4p = v4
    position = [position[i] + h / 6 * (k1p[i] + 2 * k2p[i] + 2 * k3p[i] + k4p[i]) for i in range(3)]
    velocity = [velocity[i] + h / 6 * (k1v[i] + 2 * k2v[i] + 2 * k3v[i] + k4v[i]) for i in range(3)]
    return position, velocity


def crossing_period(altitude_km: float, inclination_deg: float):
    position, velocity = initial_state(altitude_km, inclination_deg)
    steps = int(SPAN_S / STEP_S)
    crossings = []
    previous_z = position[2]
    for index in range(1, steps + 1):
        position, velocity = step(position, velocity, STEP_S)
        current_z = position[2]
        if previous_z < 0.0 <= current_z:
            fraction = (-previous_z) / (current_z - previous_z) if current_z != previous_z else 0.0
            crossings.append((index - 1 + fraction) * STEP_S)
        previous_z = current_z

    intervals = [crossings[i + 1] - crossings[i] for i in range(len(crossings) - 1)]
    if not intervals:
        return None
    mean_period = sum(intervals) / len(intervals)
    return {
        "crossings": len(crossings),
        "meanPeriodS": mean_period,
        "meanMotionRadS": 2 * math.pi / mean_period,
        "spreadS": max(intervals) - min(intervals),
    }


def main() -> None:
    cases = []
    for name, altitude, inclination in ORBITS:
        measured = crossing_period(altitude, inclination)
        cases.append({"name": name, "altitudeKm": altitude, "inclinationDeg": inclination, **(measured or {})})

    out = Path(__file__).resolve().parents[3] / "fixtures/geometry/oracle-period.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generator": "tools/generators/geometry/make_oracle_period.py",
        "note": "Mean nodal period from equator crossings, which needs no reference direction.",
        "stepS": STEP_S,
        "spanS": SPAN_S,
        "cases": cases,
    }
    out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out} with {len(cases)} orbits")


if __name__ == "__main__":
    main()
