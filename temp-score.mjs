import { readFileSync, writeFileSync } from 'node:fs';

const file = 'packages/engine/src/solver/candidates.ts';
let text = readFileSync(file, 'utf8');

const oldScore = text.slice(text.indexOf('export function scoreCandidate('));
const endIndex = oldScore.indexOf('\n}\n');
const oldFn = oldScore.slice(0, endIndex + 3);

const newFn = `export function makeScorer(
  frontier: readonly Candidate[],
  weights: CandidateWeights,
): (candidate: Candidate) => number {
  // The frontier's spans do not change between comparisons, so they are computed
  // once. Rebuilding them per comparison made scoring quadratic in the frontier
  // size, which the wider W3.4 enumeration cannot afford.
  const satellites = frontier.map((item) => item.metrics.satellites);
  const margins = frontier.map((item) => item.metrics.marginDeg);
  const latencies = frontier.map((item) => item.metrics.latencyMs);
  const minSatellites = Math.min(...satellites);
  const minMargin = Math.min(...margins);
  const minLatency = Math.min(...latencies);
  const span = (min: number, max: number): number => (max - min === 0 ? 1 : max - min);
  const satellitesSpan = span(minSatellites, Math.max(...satellites));
  const marginSpan = span(minMargin, Math.max(...margins));
  const latencySpan = span(minLatency, Math.max(...latencies));
  const marginIsFlat = Math.max(...margins) === minMargin;
  const totalWeight = weights.satellites + weights.margin + weights.latency;
  if (totalWeight === 0) {
    return () => 0;
  }
  return (candidate) => {
    const satelliteScore = 1 - (candidate.metrics.satellites - minSatellites) / satellitesSpan;
    const marginScore = marginIsFlat ? 1 : (candidate.metrics.marginDeg - minMargin) / marginSpan;
    const latencyScore = 1 - (candidate.metrics.latencyMs - minLatency) / latencySpan;
    return (
      (weights.satellites * satelliteScore + weights.margin * marginScore + weights.latency * latencyScore) / totalWeight
    );
  };
}

/**
 * Score one candidate against a frontier.
 * @param candidate the candidate
 * @param frontier the frontier the metrics are normalised against
 * @param weights objective weights
 * @returns the weighted score, between 0 and 1
 */
export function scoreCandidate(
  candidate: Candidate,
  frontier: readonly Candidate[],
  weights: CandidateWeights,
): number {
  return makeScorer(frontier, weights)(candidate);
}
`;

text = text.replace(oldFn, newFn);

text = text.replace(
  `  const ranked = [...frontier].sort(
    (a, b) => scoreCandidate(b, frontier, weights) - scoreCandidate(a, frontier, weights) || a.id.localeCompare(b.id),
  );`,
  `  const score = makeScorer(frontier, weights);
  const ranked = [...frontier].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));`,
);

text = text.replace(
  "import { searchContinuous } from '../orbit/continuous';",
  "import { searchContinuous } from '../orbit/continuous';\nimport { enumerateGeometries } from '../orbit/enumerate';",
);

const oldBlock = `  for (const orbit of ALTITUDES) {
    if (specified.class !== undefined && specified.class !== 'auto' && orbit.orbitClass !== specified.class) {
      continue;
    }
    const altitudeKm = locks.altitudeKm ?? specified.altitudeKm ?? orbit.altitudeKm;
    const inclinationDeg = locks.inclinationDeg ?? specified.inclinationDeg ?? orbit.inclinationDeg;
    const orbitClass: 'LEO' | 'MEO' | 'GEO' =
      altitudeKm <= 2000 ? 'LEO' : altitudeKm < 35_000 ? 'MEO' : 'GEO';
    options.set(\`\${orbitClass}-\${altitudeKm}-\${inclinationDeg}\`, { orbitClass, altitudeKm, inclinationDeg });
  }`;

const newBlock = `  // W3.4: the ladders and inclination sets come from the plan, not a hand-written
  // table. A measured in-view request costs a coverage run per trial, so it is
  // limited to a short list until the worker exists (P2-10, P3-6).
  const typedAltitudeKm = locks.altitudeKm ?? specified.altitudeKm;
  const typedInclinationDeg = locks.inclinationDeg ?? specified.inclinationDeg;
  const geometries = enumerateGeometries({
    class: specified.class,
    extentDeg: targetLatitudeExtent(inputs.targets),
    ...(typedAltitudeKm === undefined ? {} : { altitudeKm: typedAltitudeKm }),
    ...(typedInclinationDeg === undefined ? {} : { inclinationDeg: typedInclinationDeg }),
    ...(continuousN >= 2 ? { cap: 6 } : {}),
  });
  for (const geometry of geometries) {
    options.set(\`\${geometry.orbitClass}-\${geometry.altitudeKm}-\${geometry.inclinationDeg}\`, geometry);
  }`;

if (!text.includes(oldBlock)) {
  throw new Error('table loop not found');
}
text = text.replace(oldBlock, newBlock);
text = text.replace(/const ALTITUDES:[\s\S]*?\n\];\n\n/, '');
writeFileSync(file, text, 'utf8');
console.log('scorer precomputed and enumeration wired');
