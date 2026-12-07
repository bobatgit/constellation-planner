import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { DEFAULT_RANKING, DEFAULT_WEIGHTS, ProjectSchema } from './project';
import { parseProjectDocument, parseProjectText, serializeProject } from './load';
import { utf8ByteLength } from './json';

const NATIVE_RUNS = 10_000;

/** A coordinate that survives a JSON round trip unchanged. */
const coordinate = fc
  .tuple(fc.integer({ min: -180_000, max: 180_000 }), fc.integer({ min: -90_000, max: 90_000 }))
  .map(([lon, lat]) => [lon / 1000, lat / 1000]);

const identifier = fc.stringMatching(/^[a-z][a-z0-9-]{0,15}$/);

const demand = fc.record({
  value: fc.integer({ min: 0, max: 1_000_000 }),
  unit: fc.constantFrom('users', 'bps'),
});

const targetBase = {
  id: identifier,
  name: fc.string({ maxLength: 40 }),
  priority: fc.constantFrom('must', 'should'),
  demand: fc.option(demand, { nil: undefined }),
};

const target = fc.oneof(
  fc.record({ ...targetBase, kind: fc.constant('point'), position: coordinate }),
  fc.record({
    ...targetBase,
    kind: fc.constant('circle'),
    position: coordinate,
    radiusKm: fc.integer({ min: 0, max: 2000 }),
  }),
  fc.record({
    ...targetBase,
    kind: fc.constant('polygon'),
    polygon: fc.array(fc.array(coordinate, { minLength: 3, maxLength: 6 }), { minLength: 1, maxLength: 2 }),
  }),
  fc.record({ ...targetBase, kind: fc.constant('region'), regionCode: fc.constantFrom('DE', 'FR-NOR', 'JP-13') }),
  fc.record({
    ...targetBase,
    kind: fc.constant('corridor'),
    path: fc.array(coordinate, { minLength: 2, maxLength: 5 }),
    widthKm: fc.integer({ min: 1, max: 2000 }),
  }),
);

const coverage = fc.oneof(
  fc.record({ mode: fc.constant('continuous'), nInView: fc.integer({ min: 1, max: 6 }) }),
  fc.record({
    mode: fc.constant('windows'),
    maxGapMin: fc.integer({ min: 1, max: 720 }),
    minContactMin: fc.integer({ min: 1, max: 60 }),
  }),
);

const orbit = fc.record({
  class: fc.constantFrom('auto', 'LEO', 'MEO', 'GEO'),
  altitudeKm: fc.option(fc.integer({ min: 0, max: 100_000 }), { nil: undefined }),
  inclinationDeg: fc.option(fc.integer({ min: 0, max: 180 }), { nil: undefined }),
  sunSync: fc.option(fc.boolean(), { nil: undefined }),
  family: fc.option(fc.constantFrom('walkerDelta', 'walkerStar', 'equatorialRing', 'geoSlots'), { nil: undefined }),
  designLifeYr: fc.option(fc.constantFrom(5, 12, 15), { nil: undefined }),
});

const decision = fc.record({
  ranking: fc.constant([...DEFAULT_RANKING]),
  weights: fc.constant({ ...DEFAULT_WEIGHTS }),
  audience: fc.constantFrom('engineer', 'business', 'hobbyist'),
});

const inputs = fc.record({
  targets: fc.array(target, { minLength: 1, maxLength: 2 }),
  minElevationDeg: fc.option(fc.integer({ min: 0, max: 60 }), { nil: undefined }),
  coverage,
  orbit,
  decision,
});

const projectDocument = fc.record({
  schemaVersion: fc.constant('1.0.0'),
  meta: fc.record({
    id: identifier,
    name: fc.string({ maxLength: 60 }),
    created: fc.constant('2026-12-06T00:00:00Z'),
    modified: fc.constant('2026-12-06T00:00:00Z'),
    appVersion: fc.constant('0.0.0'),
  }),
  inputs,
  assumed: fc.array(fc.string({ minLength: 1, maxLength: 30 }), { maxLength: 3 }),
});

describe('project schema @gate-P0', () => {
  test('P0-2: save then load is deep-equal for generated projects', () => {
    fc.assert(
      fc.property(projectDocument, (raw) => {
        const project = parseProjectDocument(raw);
        const reloaded = parseProjectText(serializeProject(project));
        expect(reloaded).toEqual(project);
      }),
      { numRuns: NATIVE_RUNS },
    );
    // Ten thousand generated projects take about 26 s on its own and longer under
    // parallel load, which the default 20 s budget reported as a failure twice.
  }, 180_000);

  test('P0-2: the schema rejects a document with no targets field', () => {
    expect(() =>
      ProjectSchema.parse({
        schemaVersion: '1.0.0',
        meta: { id: 'p', name: 'n', created: 'c', modified: 'm', appVersion: '0' },
        inputs: { coverage: { mode: 'continuous', nInView: 1 }, orbit: { class: 'auto' } },
        assumed: [],
      }),
    ).toThrow();
  });

  test('unknown fields survive a load', () => {
    const raw = {
      schemaVersion: '1.0.0',
      meta: {
        id: 'p1',
        name: 'example',
        created: '2026-12-06T00:00:00Z',
        modified: '2026-12-06T00:00:00Z',
        appVersion: '0.0.0',
        reviewer: 'kept',
      },
      inputs: {
        targets: [{ id: 't1', name: 'Point', kind: 'point', position: [1, 2], priority: 'must' }],
        coverage: { mode: 'continuous', nInView: 1 },
        orbit: { class: 'auto' },
        decision: { ranking: [...DEFAULT_RANKING], weights: { ...DEFAULT_WEIGHTS }, audience: 'engineer' },
        notes: 'kept too',
      },
      assumed: [],
    };
    const project = parseProjectDocument(raw) as unknown as Record<string, unknown>;
    expect(project['meta']).toMatchObject({ reviewer: 'kept' });
    expect(project['inputs']).toMatchObject({ notes: 'kept too' });
  });

  test('UTF-8 byte length counts multibyte text', () => {
    expect(utf8ByteLength('abc')).toBe(3);
    expect(utf8ByteLength('東京')).toBe(6);
    expect(utf8ByteLength('é')).toBe(2);
  });
});
