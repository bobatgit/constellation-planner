export type {
  CoverageSummary,
  EngineClient,
  LinkBudgetRequest,
  LinkBudgetResult,
  SolveOptions,
  SolveProgress,
  SolveResult,
  Unsubscribe,
  VerificationReport,
} from './client';
export { StubEngineClient, hashInputs } from './stub';
export {
  EARTH_RADIUS_KM,
  boundsAreaKm2,
  capRadiusKm,
  clipRingToBounds,
  corridorAreaKm2,
  distanceKm,
  polygonAreaKm2,
  polylineLengthKm,
  sphericalCapAreaKm2,
} from './geodesy';
export type { LonLat, LonLatBounds } from './geodesy';
export { compareReadiness, computeReadiness } from './readiness';
export type { NextInput, Readiness, ReadinessLevel } from './readiness';
export { bandForLatitude, latLonToUtm, utmToLatLon, zoneFor } from './grids/utm';
export type { UtmCoordinate } from './grids/utm';
export {
  centralHalfAngleDeg,
  eclipseFraction,
  footprintAreaKm2,
  footprintRadiusKm,
  nadirAngleDeg,
  orbitalPeriodS,
  slantRangeKm,
} from './orbit/coverage';
export { C_KM_S, EARTH_ROTATION_RAD_S, J2, MU_KM3_S2, SECONDS_PER_DAY, WGS84_A_KM, WGS84_E2, WGS84_F, WGS84_INV_F } from './orbit/constants';
export { ecefToEci, ecefToGeodetic, eciToEcef, geodeticToEcef, gmstRadians } from './orbit/frames';
export type { Vector3 } from './orbit/frames';
export {
  dwellDensity,
  geoCoverageLatitudeDeg,
  geoLambdaDeg,
  geoSlotCovers,
  lambdaForStreets,
  ringSatellites,
  streetHalfWidthDeg,
  streetsPlanes,
  streetsSizing,
} from './orbit/sizing';
export type { Sizing } from './orbit/sizing';
export {
  driftedPeriodS,
  groundTrack,
  j2Rates,
  meanMotion,
  positionEcef,
  positionEci,
  subPoint,
  timeStepS,
} from './orbit/propagate';
export type { J2Rates, Orbit } from './orbit/propagate';
export {
  MAX_GRID_POINTS,
  boundsOf,
  boxLattice,
  buildGrid,
  distanceToSegmentKm,
  fibonacciLattice,
  gridSpacingKm,
  ringContains,
  targetContains,
} from './orbit/grid';
export type { Bounds, EvaluationGrid, GridPoint } from './orbit/grid';
export {
  buildWalker,
  elevationDeg,
  runCoverage,
  satelliteSubPoint,
  separationDeg,
} from './orbit/coverage-run';
export type { CoverageRun, CoverageRunSummary, PointCoverage, WalkerSatellite } from './orbit/coverage-run';
export { raanForSubPointLon } from './orbit/propagate';
export { requiredCoveredFraction, searchWindows } from './orbit/windows';
export { searchContinuous } from './orbit/continuous';
export type { ContinuousCandidate, ContinuousResult } from './orbit/continuous';
export type { WindowsCandidate, WindowsResult } from './orbit/windows';
export {
  ATLAS_LAYOUT,
  HALF_ANGLE_QUANTUM_DEG,
  LATITUDE_BIN_QUANTUM_DEG,
  decodeAtlas,
  encodeAtlas,
  latitudeBin,
  quantiseHalfAngle,
} from './orbit/atlas';
export type { AtlasIdentity, AtlasKey, AtlasRow, AtlasTable } from './orbit/atlas';
export { footprintRadiusFor, resolveConflicts, ruleIds } from './solver/conflicts';
export type { ConflictResult, Override } from './solver/conflicts';
export {
  buildCandidates,
  dominates,
  paretoFrontier,
  scoreCandidate,
  selectTradeoffSet,
  targetLatitudeExtent,
} from './solver/candidates';
export type { Candidate, CandidateMetrics, CandidateWeights, TradeoffSet } from './solver/candidates';
export { adviceRuleIds, advise } from './solver/advice';
export type { AdviceCard, AdviceContext, CardKind } from './solver/advice';
export { advisorRuleIds, preferInput, previewAdvice, solve, verifyWithTier2 } from './solver/solve';
export { categoryOfInput } from './solver/conflicts';
export type { SolverOptions, SolverResult, Tier2Check } from './solver/solve';
export { LocalEngineClient } from './local-client';
export type { LocalSolveResult } from './local-client';

export {
  SOLID_STATE_EFFICIENCY,
  TWT_EFFICIENCY,
  apertureForGainM,
  beamAreaKm2,
  beamCount,
  dcPowerW,
  gainForEirpDbi,
  groundBeamDiameterKm,
  payloadPower,
  rfPowerDbW,
} from './payload/beams';
export type { PayloadPower } from './payload/beams';
// eclipseFraction and orbitalPeriodS are already exported from the orbit modules.
export { criticalBetaDeg, eclipseDurationMin, sunlitFraction } from './payload/eclipse';
export { MASS_BAND_FRACTION, STANDARD_GRAVITY, busMassKg, massBand, massChain, propellantMassKg } from './payload/mass';
export type { MassChain, MassChainInput } from './payload/mass';
export { coverGateways, optimalGatewayCount } from './ground/gateways';
export type { GatewayCandidate, GatewayPlan } from './ground/gateways';
export { FEEDER_VISIBILITY_REQUIREMENT, jointFeederVisibility } from './ground/feeder';
export type { FeederVisibility, FeederVisibilityInput } from './ground/feeder';
export { simulateStoreForward } from './ground/store-forward';
export type { ContactWindow, StoreForwardInput, StoreForwardResult } from './ground/store-forward';
export { dopplerShiftHz, geoLookAngles, oneWayDelayS, rangeRateMs, roundTripDelayS } from './ground/terminal';
export type { LookAngles } from './ground/terminal';
export { positionsAt } from './orbit/positions';
export type { PositionQuery, SatellitePosition } from './orbit/positions';
