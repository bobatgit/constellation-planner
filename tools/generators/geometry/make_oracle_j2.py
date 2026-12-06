"""Numerical J2 oracle for gate P2-5.

The engine propagates a circular orbit with closed-form J2 secular drift. This
script integrates the full two-body plus J2 equations of motion with RK4, which
includes the short-period terms the closed form omits. Their difference is what
the gate bounds: 20 km for LEO, 5 km for MEO and GEO.

Run from the repository root:

    python tools/generators/geometry/make_oracle_j2.py
"""

import json
import math
from pathlib import Path

R = 6371.0088
MU = 398600.4418
J2 = 1.08263e-3

ORBITS = [
    ("LEO", 550.0, 53.0),
    ("MEO", 23222.0, 56.0),
    ("GEO", 35786.0, 0.0),
]

SAMPLE_HOURS = [0.0, 1.0, 6.0, 12.0, 18.0, 24.0]
STEP_S = 10.0


def initial_state(altitude_km: float, inclination_deg: float, raan_deg: float = 30.0, arg_lat_deg: float = 0.0):
    """Circular orbital state in the inertial frame."""
    radius = R + altitude_km
    inc = math.radians(inclination_deg)
    raan = math.radians(raan_deg)
    u = math.radians(arg_lat_deg)

    def direction(u_angle: float):
        cos_u, sin_u = math.cos(u_angle), math.sin(u_angle)
        cos_o, sin_o = math.cos(raan), math.sin(raan)
        return [
            radius * (cos_o * cos_u - sin_o * sin_u * inc_cos),
            radius * (sin_o * cos_u + cos_o * sin_u * inc_cos),
            radius * sin_u * math.sin(inc),
        ]

    inc_cos = math.cos(inc)
    position = direction(u)
    speed = math.sqrt(MU / radius)

    # Velocity is the derivative with respect to the argument of latitude.
    def tangent(u_angle: float):
        cos_u, sin_u = math.cos(u_angle), math.sin(u_angle)
        cos_o, sin_o = math.cos(raan), math.sin(raan)
        return [
            radius * (-cos_o * sin_u - sin_o * cos_u * inc_cos),
            radius * (-sin_o * sin_u + cos_o * cos_u * inc_cos),
            radius * cos_u * math.sin(inc),
        ]

    unit = tangent(u)
    length = math.sqrt(sum(component * component for component in unit))
    velocity = [component / length * speed for component in unit]
    return position, velocity


def acceleration(position):
    """Two-body plus J2 acceleration."""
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


def propagate(position, velocity, steps: int, step_s: float):
    """RK4 integration."""
    p = list(position)
    v = list(velocity)
    for _ in range(steps):
        k1v = acceleration(p)
        k1p = v
        p2 = [p[i] + 0.5 * step_s * k1p[i] for i in range(3)]
        v2 = [v[i] + 0.5 * step_s * k1v[i] for i in range(3)]
        k2v = acceleration(p2)
        k2p = v2
        p3 = [p[i] + 0.5 * step_s * k2p[i] for i in range(3)]
        v3 = [v[i] + 0.5 * step_s * k2v[i] for i in range(3)]
        k3v = acceleration(p3)
        k3p = v3
        p4 = [p[i] + step_s * k3p[i] for i in range(3)]
        v4 = [v[i] + step_s * k3v[i] for i in range(3)]
        k4v = acceleration(p4)
        k4p = v4
        p = [p[i] + step_s / 6 * (k1p[i] + 2 * k2p[i] + 2 * k3p[i] + k4p[i]) for i in range(3)]
        v = [v[i] + step_s / 6 * (k1v[i] + 2 * k2v[i] + 2 * k3v[i] + k4v[i]) for i in range(3)]
    return p, v


def main() -> None:
    """Write the oracle fixture."""
    cases = []
    for name, altitude, inclination in ORBITS:
        position, velocity = initial_state(altitude, inclination)
        samples = []
        hour = 0.0
        for target_hour in SAMPLE_HOURS:
            steps = int(round((target_hour - hour) * 3600 / STEP_S))
            if steps > 0:
                position, velocity = propagate(position, velocity, steps, STEP_S)
                hour = target_hour
            samples.append(
                {
                    "hours": target_hour,
                    "eciKm": [round(component, 3) for component in position],
                }
            )
        cases.append(
            {
                "name": name,
                "altitudeKm": altitude,
                "inclinationDeg": inclination,
                "raanDeg": 30.0,
                "argLatDeg": 0.0,
                "stepS": STEP_S,
                "samples": samples,
            }
        )

    out = Path(__file__).resolve().parents[3] / "fixtures/geometry/oracle-j2.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generator": "tools/generators/geometry/make_oracle_j2.py",
        "note": "RK4 integration of two-body plus J2, sampled over 24 hours.",
        "radiusKm": R,
        "muKm3S2": MU,
        "j2": J2,
        "cases": cases,
    }
    out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out} with {len(cases)} orbits")


if __name__ == "__main__":
    main()
