"""Mean-element oracle for gate P2-5.

The engine treats (a = R + h, e = 0, i) as mean elements. Comparing raw positions
against a numerically integrated orbit therefore compares mean with osculating,
which is what produced the 857.8 km earlier. This script extracts mean elements
from the numerical orbit by averaging the osculating ones, which is the comparison
that is actually well posed.

Run from the repository root:

    python tools/generators/geometry/make_oracle_mean.py
"""

import json
import math
from pathlib import Path

R = 6371.0088
MU = 398600.4418
J2 = 1.08263e-3
STEP_S = 10.0
SAMPLE_EVERY = 6  # one sample per minute
SPAN_S = 86_400.0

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
    position = [radius * cos_o, radius * sin_o, 0.0]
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


def osculating(position, velocity):
    """Semi-major axis, inclination and eccentricity of the current state."""
    r = math.sqrt(sum(component * component for component in position))
    v2 = sum(component * component for component in velocity)
    semi_major = 1.0 / (2.0 / r - v2 / MU)

    h = [
        position[1] * velocity[2] - position[2] * velocity[1],
        position[2] * velocity[0] - position[0] * velocity[2],
        position[0] * velocity[1] - position[1] * velocity[0],
    ]
    h_norm = math.sqrt(sum(component * component for component in h))
    inclination = math.acos(max(-1.0, min(1.0, h[2] / h_norm)))

    rv = sum(position[i] * velocity[i] for i in range(3))
    factor = v2 - MU / r
    e_vector = [(factor * position[i] - rv * velocity[i]) / MU for i in range(3)]
    eccentricity = math.sqrt(sum(component * component for component in e_vector))
    return semi_major, math.degrees(inclination), eccentricity


def mean_elements(altitude_km: float, inclination_deg: float):
    position, velocity = initial_state(altitude_km, inclination_deg)
    steps = int(SPAN_S / STEP_S)
    samples = []
    for index in range(steps + 1):
        if index % SAMPLE_EVERY == 0 and index * STEP_S > 6_000:
            # Skip the first hour so the short-period oscillation is stationary.
            samples.append(osculating(position, velocity))
        position, velocity = step(position, velocity, STEP_S)

    count = len(samples)
    mean_a = sum(item[0] for item in samples) / count
    mean_i = sum(item[1] for item in samples) / count
    mean_e = sum(item[2] for item in samples) / count
    spread_a = max(item[0] for item in samples) - min(item[0] for item in samples)
    spread_i = max(item[1] for item in samples) - min(item[1] for item in samples)
    return {
        "meanAKm": mean_a,
        "meanInclinationDeg": mean_i,
        "meanEccentricity": mean_e,
        "osculatingSpreadAKm": spread_a,
        "osculatingSpreadInclinationDeg": spread_i,
        "samples": count,
    }


def main() -> None:
    cases = []
    for name, altitude, inclination in ORBITS:
        measured = mean_elements(altitude, inclination)
        cases.append({"name": name, "altitudeKm": altitude, "inclinationDeg": inclination, **measured})

    out = Path(__file__).resolve().parents[3] / "fixtures/geometry/oracle-mean-elements.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generator": "tools/generators/geometry/make_oracle_mean.py",
        "note": "Mean elements averaged from the osculating values of a numerical integration.",
        "stepS": STEP_S,
        "spanS": SPAN_S,
        "cases": cases,
    }
    out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out} with {len(cases)} orbits")


if __name__ == "__main__":
    main()
