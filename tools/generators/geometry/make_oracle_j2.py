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




def measure_rates(altitude_km: float, inclination_deg: float, hours: float = 24.0):
    """Fit the node and in-plane rates from a numerical integration.

    The fitted rates do not depend on the initial offset between mean and
    osculating elements, so they compare directly with the closed-form rates in
    PRD 4.5. That is the comparison the position table cannot make.
    """
    position, velocity = initial_state(altitude_km, inclination_deg)
    samples = []
    steps = int(hours * 3600 / STEP_S)
    sample_every = int(60 / STEP_S)
    for step in range(steps + 1):
        if step % sample_every == 0:
            h = [
                position[1] * velocity[2] - position[2] * velocity[1],
                position[2] * velocity[0] - position[0] * velocity[2],
                position[0] * velocity[1] - position[1] * velocity[0],
            ]
            h_norm = math.sqrt(sum(component * component for component in h))
            node = [-h[1], h[0], 0.0]
            node_norm = math.sqrt(node[0] ** 2 + node[1] ** 2)
            # An equatorial orbit has no node: the node vector vanishes and RAAN
            # is undefined, so it is reported as None rather than divided by zero.
            raan = None if node_norm < 1e-9 else math.atan2(node[1], node[0])
            # In-plane basis: node direction and its perpendicular.
            if node_norm < 1e-9:
                # Equatorial: take the inertial x axis as the reference direction.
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
            u = math.atan2(along_perp, along_node)
            samples.append((step * STEP_S, raan, u))
        position, velocity = propagate(position, velocity, 1, STEP_S)

    def fit(values):
        """Least-squares slope with unwrapping, in radians per second."""
        unwrapped = [values[0][1]]
        for index in range(1, len(values)):
            delta = values[index][1] - values[index - 1][1]
            while delta > math.pi:
                delta -= 2 * math.pi
            while delta < -math.pi:
                delta += 2 * math.pi
            unwrapped.append(unwrapped[-1] + delta)
        times = [item[0] for item in values]
        mean_t = sum(times) / len(times)
        mean_v = sum(unwrapped) / len(unwrapped)
        numerator = sum((times[i] - mean_t) * (unwrapped[i] - mean_v) for i in range(len(times)))
        denominator = sum((t - mean_t) ** 2 for t in times)
        return numerator / denominator

    raan_samples = [(t, raan) for t, raan, _ in samples if raan is not None]
    return {
        "raanRateRadS": fit(raan_samples) if len(raan_samples) > 2 else None,
        "argLatRateRadS": fit([(t, u) for t, _, u in samples]),
    }


def main_rates() -> None:
    """Write the fitted-rate fixture."""
    cases = []
    for name, altitude, inclination in ORBITS:
        rates = measure_rates(altitude, inclination)
        cases.append(
            {
                "name": name,
                "altitudeKm": altitude,
                "inclinationDeg": inclination,
                "raanDeg": 30.0,
                "argLatDeg": 0.0,
                **rates,
            }
        )
    out = Path(__file__).resolve().parents[3] / "fixtures/geometry/oracle-rates.json"
    payload = {
        "generator": "tools/generators/geometry/make_oracle_j2.py",
        "note": "Rates fitted from a numerical integration, independent of the initial mean-osculating offset.",
        "stepS": STEP_S,
        "cases": cases,
    }
    out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out} with {len(cases)} orbits")


if __name__ == "__main__":
    main_rates()
