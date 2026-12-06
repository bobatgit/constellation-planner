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
