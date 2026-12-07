/**
 * Export writers, PRD section 12.
 *
 * Every writer here is a pure function of the project and the engine's results: no clock, no DOM, no
 * network. The Phase 6 CZML writer lives beside them for the same reason.
 */

export { addSecondsIso, buildCzml, type CzmlOptions, type CzmlPacket, type CzmlTrack } from './czml';
export {
  formatTle,
  formatTleEpoch,
  meanMotionRevPerDay,
  readTle,
  tleChecksum,
  type Tle,
  type TleInput,
} from './tle';
export {
  FORCE_MODEL_COMMENT,
  escapeXml,
  writeOemKvn,
  writeOemXml,
  type OemInput,
  type OemState,
} from './oem';
export { csvCell, UTF8_BOM, writeCsv, writeCsvBundle, type CsvTable } from './csv';
export {
  buildReport,
  checkTemplates,
  literalsIn,
  resolveTokens,
  tokensIn,
  type ReportAudience,
  type ReportField,
  type ReportSection,
  type ReportView,
  type ResolvedSection,
} from './report';
export {
  coarsenRing,
  coarsenToBudget,
  featureCount,
  fitFeatures,
  escapeKml,
  vertexCount,
  writeKml,
  type KmlInput,
  type KmlLine,
  type KmlPolygon,
  type Ring,
} from './kmz';
export {
  fitAnimatedKml,
  utf8Bytes,
  writeAnimatedKml,
  type AnimatedInput,
  type AnimatedResult,
  type AnimatedTrack,
  type TrackSample,
} from './kmz-animated';
export { PAGE, renderReportSvg, wrapText, type ReportRenderOptions } from './report-render';
export { buildExportBundle, type BundleFile, type BundleInput } from './bundle';
