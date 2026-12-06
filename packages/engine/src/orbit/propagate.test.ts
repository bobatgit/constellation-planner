import { describe, expect, it } from 'vitest';
import { EARTH_RADIUS_KM } from './constants';
import { positionEcef, positionEci, driftedPeriodS, groundTrack, j2Rates, subPoint, timeStepS } from './propagate';

/**
 * Gate P2-5's properties that hold without the offline oracle: the radius is
 * constant, the orbit closes after one drifted period, the node regresses for a
 * prograde orbit, and the run is deterministic. The Orekit distance comparison
 * is a separate job, recorded in the evidence file.
 */

const ORBIT = { altitudeKm: 550, inclinationDeg: 53, raanDeg: 30, argLatDeg: 0 };
const EPOCH = 1_797_000_000;

const radiusOf = (position: readonly [number, number, number]): number =>
  Math.hypot(position[0], position[1], position[2]);

describe('propagation', () => {
  it('keeps the radius constant', () => {
    for (const t of [0, 600, 3600, 86_400]) {
      expect(radiusOf(positionEci(ORBIT, t))).toBeCloseTo(EARTH_RADIUS_KM + 550, 6);
    }
  });

  it('returns to the same latitude after one drifted period', () => {
    const period = driftedPeriodS(ORBIT);
    const before = subPoint(positionEcef(ORBIT, EPOCH, 0));
    const after = subPoint(positionEcef(ORBIT, EPOCH, period));
    // The argument of latitude closes; the node does not, so only latitude repeats.
    expect(after.latDeg).toBeCloseTo(before.latDeg, 1);
  });

  it('regresses the node by the rate over one period', () => {
    const period = driftedPeriodS(ORBIT);
    const start = positionEci(ORBIT, 0);
    const after = positionEci(ORBIT, period);
    const angle = (v: readonly [number, number, number]): number => Math.atan2(v[1], v[0]);
    const delta = ((angle(after) - angle(start) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    expect(delta).toBeCloseTo(j2Rates(ORBIT).raanDot * period, 6);
  });

  it('regresses the node for a prograde orbit', () => {
    expect(j2Rates(ORBIT).raanDot).toBeLessThan(0);
  });

  it('advances the node for a retrograde orbit', () => {
    expect(j2Rates({ ...ORBIT, inclinationDeg: 120 }).raanDot).toBeGreaterThan(0);
  });

  it('drifts the ground track westwards between passes', () => {
    const [first, second] = groundTrack(ORBIT, EPOCH, 2 * driftedPeriodS(ORBIT), 30).filter(
      (sample) => Math.abs(sample.t) < 1e-9 || Math.abs(sample.t - driftedPeriodS(ORBIT)) < 15,
    );
    expect(first?.lonDeg).toBeDefined();
    // Two consecutive ascending nodes land west of each other, because the Earth
    // turns eastwards under the orbit.
    expect((second?.lonDeg ?? 0) - (first?.lonDeg ?? 0)).toBeLessThan(0);
  });

  it('stays inside the inclination band', () => {
    for (const sample of groundTrack(ORBIT, EPOCH, 86_400, 60)) {
      expect(Math.abs(sample.latDeg)).toBeLessThanOrEqual(53.5);
    }
  });

  it('is deterministic', () => {
    const a = JSON.stringify(positionEcef(ORBIT, EPOCH, 4321));
    const b = JSON.stringify(positionEcef(ORBIT, EPOCH, 4321));
    expect(a).toBe(b);
  });

  it('steps at most thirty seconds and shortens for a short pass', () => {
    expect(timeStepS()).toBe(30);
    expect(timeStepS(120)).toBe(15);
    expect(timeStepS(1000)).toBe(30);
  });

  it('reads a sub-point back to the launch latitude', () => {
    const point = subPoint(positionEcef({ ...ORBIT, argLatDeg: 0, raanDeg: 0 }, EPOCH, 0));
    expect(Math.abs(point.latDeg)).toBeLessThan(0.001);
  });
});
