import { z } from 'zod';

/**
 * Project document schema, version 1.0.0, from PRD section 11.
 *
 * Field names carry their unit: Km, MHz, Deg, Min, bps. A numeric field with
 * no unit suffix is a count or a dimensionless ratio.
 */

export const SCHEMA_VERSION = '1.0.0';
export const MAX_PROJECT_BYTES = 50_000_000;

const LonLatSchema = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

const IsoDateSchema = z.string().min(1);

const DemandSchema = z.object({
  value: z.number().min(0),
  unit: z.enum(['users', 'bps']),
});

const TargetBaseShape = {
  id: z.string().min(1),
  name: z.string().max(200),
  priority: z.enum(['must', 'should']).default('must'),
  demand: DemandSchema.optional(),
};

export const PointTargetSchema = z.object({
  ...TargetBaseShape,
  kind: z.literal('point'),
  position: LonLatSchema,
});

export const CircleTargetSchema = z.object({
  ...TargetBaseShape,
  kind: z.literal('circle'),
  position: LonLatSchema,
  radiusKm: z.number().min(0).max(2000),
});

export const PolygonTargetSchema = z.object({
  ...TargetBaseShape,
  kind: z.literal('polygon'),
  polygon: z.array(z.array(LonLatSchema).min(3)).min(1),
});

export const RegionTargetSchema = z.object({
  ...TargetBaseShape,
  kind: z.literal('region'),
  regionCode: z.string().min(1),
});

export const CorridorTargetSchema = z.object({
  ...TargetBaseShape,
  kind: z.literal('corridor'),
  path: z.array(LonLatSchema).min(2),
  widthKm: z.number().min(1).max(2000),
});

export const TargetSchema = z.discriminatedUnion('kind', [
  PointTargetSchema,
  CircleTargetSchema,
  PolygonTargetSchema,
  RegionTargetSchema,
  CorridorTargetSchema,
]);

export type Target = z.infer<typeof TargetSchema>;

export const CoverageSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('continuous'),
    nInView: z.number().int().min(1).max(6),
  }),
  z.object({
    mode: z.literal('windows'),
    maxGapMin: z.number().min(1),
    minContactMin: z.number().min(0.5),
  }),
]);

export const OrbitFamilySchema = z.enum([
  'walkerDelta',
  'walkerStar',
  'equatorialRing',
  'geoSlots',
]);

export const OrbitSchema = z.object({
  class: z.enum(['auto', 'LEO', 'MEO', 'GEO']),
  altitudeKm: z.number().min(0).max(100_000).optional(),
  inclinationDeg: z.number().min(0).max(180).optional(),
  sunSync: z.boolean().optional(),
  family: OrbitFamilySchema.optional(),
  designLifeYr: z.number().min(0.5).max(30).optional(),
});

export const ThroughputSchema = z.object({
  bps: z.number().positive(),
  basis: z.enum(['terminal', 'point', 'total']),
});

export const StoreForwardSchema = z.object({
  mbPerTerminalDay: z.number().min(0),
  maxLatencyMin: z.number().min(1).max(1440),
});

export const CommsSchema = z.object({
  downlinkMHz: z.number().min(100).max(75_000),
  uplinkMHz: z.number().min(100).max(75_000).optional(),
  channelMHz: z.number().min(0.01).max(3000).optional(),
  throughput: ThroughputSchema.optional(),
  users: z.number().int().min(1).optional(),
  activity: z.number().min(1).max(100).optional(),
  availabilityPct: z.number().min(90).max(99.99).optional(),
  linkType: z.enum(['bentPipe', 'd2d', 'storeForward']),
  storeForward: StoreForwardSchema.optional(),
  polarisation: z.enum(['rhcp', 'lhcp', 'linear']).optional(),
});

export const TerminalClassSchema = z.enum([
  'handheld',
  'iotModule',
  'portableFlatPanel',
  'fixedFlatPanel',
  'vsatDish',
]);

export const TerminalParamsSchema = z.object({
  antennaGainDb: z.number().optional(),
  diameterM: z.number().positive().optional(),
  transmitPowerW: z.number().positive().optional(),
  gOverTdBK: z.number().optional(),
  noiseFigureDb: z.number().optional(),
  maxEirpDbW: z.number().optional(),
});

export const TerminalSchema = z.object({
  class: TerminalClassSchema,
  overrides: TerminalParamsSchema.partial().optional(),
  mobility: z.enum(['fixed', 'landMobile', 'maritime', 'aeronautical']).optional(),
});

export const GroundSchema = z.object({
  candidates: z.array(LonLatSchema).optional(),
  fixed: z.array(LonLatSchema).optional(),
  exclusions: z.array(z.array(LonLatSchema).min(3)).optional(),
});

export const CategorySchema = z.enum([
  'mustTargets',
  'coverageType',
  'throughput',
  'terminalClass',
  'orbitClass',
  'frequency',
  'shouldTargets',
]);

export const WeightsSchema = z.object({
  satellites: z.number().min(0),
  mass: z.number().min(0),
  margin: z.number().min(0),
  latency: z.number().min(0),
});

export const DEFAULT_RANKING = [
  'mustTargets',
  'coverageType',
  'throughput',
  'terminalClass',
  'orbitClass',
  'frequency',
  'shouldTargets',
] as const;

export const DEFAULT_WEIGHTS = {
  satellites: 0.25,
  mass: 0.25,
  margin: 0.25,
  latency: 0.25,
} as const;

export const DecisionSchema = z.object({
  ranking: z.array(CategorySchema),
  weights: WeightsSchema,
  audience: z.enum(['engineer', 'business', 'hobbyist']),
});

export const LayoutSchema = z.object({
  planes: z.number().int().min(1),
  perPlane: z.number().int().min(1),
  altitudeKm: z.number().min(0),
  inclinationDeg: z.number().min(0).max(180),
});

export const InputsSchema = z.object({
  targets: z.array(TargetSchema),
  minElevationDeg: z.number().min(0).max(60).optional(),
  coverage: CoverageSchema,
  orbit: OrbitSchema,
  comms: CommsSchema.optional(),
  terminal: TerminalSchema.optional(),
  ground: GroundSchema.optional(),
  decision: DecisionSchema,
  locks: LayoutSchema.partial().optional(),
});

export const CandidateSchema = z.object({
  id: z.string().min(1),
  orbitClass: z.enum(['LEO', 'MEO', 'GEO']),
  altitudeKm: z.number().min(0),
  inclinationDeg: z.number().min(0).max(180),
  planes: z.number().int().min(1),
  perPlane: z.number().int().min(1),
  totalSatellites: z.number().int().min(1),
  totalMassKg: z.number().min(0).optional(),
  worstMarginDb: z.number().optional(),
  latencyMin: z.number().min(0).optional(),
  binding: z.enum(['coverage', 'capacity', 'link', 'regulatory']),
});

export const OverrideSchema = z.object({
  ruleId: z.string().min(1),
  input: z.string().min(1),
  from: z.string(),
  to: z.string(),
  reason: z.string(),
});

export const VerificationSchema = z.object({
  status: z.enum(['pending', 'verified', 'differs']),
  checkedAt: IsoDateSchema,
  differences: z.array(
    z.object({
      metric: z.string().min(1),
      tier1: z.number(),
      tier2: z.number(),
    }),
  ),
});

export const ResultsSchema = z.object({
  engineVersion: z.string().min(1),
  tableVersions: z.record(z.string(), z.string()),
  inputsHash: z.string().min(1),
  candidates: z.array(CandidateSchema),
  recommendedId: z.string().min(1),
  overrides: z.array(OverrideSchema),
  verification: VerificationSchema,
});

export const TranscriptSchema = z.object({
  id: z.string().min(1),
  created: IsoDateSchema,
  messages: z.array(
    z.object({
      role: z.enum(['system', 'user', 'assistant', 'tool']),
      content: z.string(),
    }),
  ),
});

export const AiSchema = z.object({
  transcripts: z.array(TranscriptSchema),
});

export const MetaSchema = z.object({
  id: z.string().min(1),
  name: z.string().max(200),
  created: IsoDateSchema,
  modified: IsoDateSchema,
  appVersion: z.string().min(1),
});

export const ProjectSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  meta: MetaSchema,
  inputs: InputsSchema,
  assumed: z.array(z.string().min(1)),
  results: ResultsSchema.optional(),
  ai: AiSchema.optional(),
});

export type Override = z.infer<typeof OverrideSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type ProjectInputs = z.infer<typeof InputsSchema>;

/**
 * A patch to the inputs: any recognised field, none of them required, at any depth.
 *
 * Deep, because a patch that names one orbit field should not have to restate the rest of the orbit
 * block; strict, because a key the schema does not know is a mistake rather than something to drop.
 *
 * An assistant proposes a change by naming only the fields it would alter, so the validator has to
 * accept a subset while still refusing a value the rest of the application cannot use.
 */
export const PartialInputsSchema = z.strictObject({
  targets: z.array(TargetSchema).optional(),
  minElevationDeg: z.number().min(0).max(60).optional(),
  coverage: CoverageSchema.optional(),
  orbit: OrbitSchema.partial().optional(),
  comms: CommsSchema.partial().optional(),
  terminal: TerminalSchema.partial().optional(),
  ground: GroundSchema.optional(),
  decision: DecisionSchema.partial().optional(),
  locks: LayoutSchema.partial().optional(),
});
export type Candidate = z.infer<typeof CandidateSchema>;
