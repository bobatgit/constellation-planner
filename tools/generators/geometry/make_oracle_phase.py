"""Phase oracle for gate P2-5.

Along-track position after a day is fixed by the total unwrapped in-plane phase,
which is a real number of revolutions: 15.10, not 15. Comparing that with the
closed form's u-dot times the span answers whether the mean motion is right,
without the mean-versus-osculating offset that spoiled the position comparison.

Run from the repository root:

    python tools/generators/geometry/make_oracle_phase.py
"""

import json
import math
from pathlib import Path

R = 6371.0088
MU = 398600.4418
J2 = 1.08263e-3
STEP_S = 5.0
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


def in_plane_angle(position, velocity):
    """Argument of latitude: angle from the ascending node within the orbit plane."""
    h = [
        position[1] * velocity[2] - position[2] * velocity[1],
        position[2] * velocity[0] - position[0] * velocity[2],
        position[0] * velocity[1] - position[1] * velocity[0],
    ]
    h_norm = math.sqrt(sum(component * component for component in h))
    node = [-h[1], h[0], 0.0]
    node_norm = math.sqrt(node[0] ** 2 + node[1] ** 2)
    if node_norm < 1e-9:
        n_hat = [1.0, 0.0, 0.0]
    else:
        n_hat = [node[0] / node_norm, node[1] / node_norm, 0.0]
    m_hat = [
        (h[1] * n_hat[2] - h[2] * n_hat[1]) / h_norm,
        (h[2] * n_hat[0] - h[0] * n_hat[2]) / h_norm,
        (h[0] * n_hat[1] - h[1] * n_hat[0]) / h_norm,
    ]
    along_node = sum(position[i] * n_hat[i] for i in range(3))
    along_perp = sum(position[i] * m_hat[i] for i in range(3))
    return math.atan2(along_perp, along_node)


def total_phase(altitude_km: float, inclination_deg: float):
    position, velocity = initial_state(altitude_km, inclination_deg)
    steps = int(SPAN_S / STEP_S)
    previous = in_plane_angle(position, velocity)
    phase = 0.0
    for _ in range(steps):
        position, velocity = step(position, velocity, STEP_S)
        current = in_plane_angle(position, velocity)
        delta = current - previous
        while delta > math.pi:
            delta -= 2 * math.pi
        while delta < -math.pi:
            delta += 2 * math.pi
        phase += delta
        previous = current
    return phase


def main() -> None:
    cases = []
    for name, altitude, inclination in ORBITS:
        phase = total_phase(altitude, inclination)
        cases.append(
            {
                "name": name,
                "altitudeKm": altitude,
                "inclinationDeg": inclination,
                "spanS": SPAN_S,
                "totalPhaseRad": phase,
                "revolutions": phase / (2 * math.pi),
            }
        )

    out = Path(__file__).resolve().parents[3] / "fixtures/geometry/oracle-phase.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generator": "tools/generators/geometry/make_oracle_phase.py",
        "note": "Total unwrapped in-plane phase over one day, from a numerical integration.",
        "stepS": STEP_S,
        "cases": cases,
    }
    out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out} with {len(cases)} orbits")


if __name__ == "__main__":
    main()
