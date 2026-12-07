/**
 * Export bundle, PRD section 12, work package W8.7.
 *
 * One call produces every file a user can download, from the same inputs and the same solve result, so the
 * CSV, the TLE, the OEM, the KML and the report cannot disagree about the design. Each file is named here,
 * which is what makes the bundle checkable: a missing export is a missing key, not a silent gap.
 */

import type { ProjectInputs } from '@cp/schema';
import { buildWalker, positionEcef } from '@cp/engine';
import { writeCsvBundle, type CsvTable } from './csv';
import { writeKml, type KmlInput } from './kmz';
import { writeOemKvn, writeOemXml, type OemState } from './oem';
import { buildReport, type ReportField, type ReportSection } from './report';
import { renderReportSvg } from './report-render';
import { formatTle, tleChecksum } from './tle';

/** What the bundle needs. */
export interface BundleInput {
  /** Project inputs. */
  inputs: ProjectInputs;
  /** The design the solver recommended, when one exists. */
  design?: {
    id: string;
    planes: number;
    perPlane: number;
    altitudeKm: number;
    inclinationDeg: number;
    totalSatellites: number;
  };
  /** Epoch for the exports, Unix seconds. */
  epochUnixSeconds: number;
  /** Project name, used in file headers and the report title. */
  projectName: string;
}

/** A produced file. */
export interface BundleFile {
  /** File name, with its extension. */
  name: string;
  /** Its text. */
  text: string;
  /** True when the writer had to give something up to fit a limit. */
  coarsened?: boolean;
  /** A sentence shown with the file when it was coarsened. */
  warning?: string;
}

/** The tables a CSV bundle carries. */
function csvTables(input: BundleInput): CsvTable[] {
  const targets: CsvTable = {
    name: 'targets',
    headers: ['id', 'name', 'kind', 'longitude (deg)', 'latitude (deg)', 'priority'],
    rows: input.inputs.targets.map((target) => [
      target.id,
      target.name,
      target.kind,
      'position' in target ? (target.position?.[0] ?? '') : '',
      'position' in target ? (target.position?.[1] ?? '') : '',
      target.priority,
    ]),
  };
  const tables: CsvTable[] = [targets];
  if (input.design !== undefined) {
    tables.push({
      name: 'design',
      headers: ['id', 'planes', 'per_plane', 'total_satellites', 'altitude (km)', 'inclination (deg)'],
      rows: [
        [
          input.design.id,
          input.design.planes,
          input.design.perPlane,
          input.design.totalSatellites,
          input.design.altitudeKm,
          input.design.inclinationDeg,
        ],
      ],
    });
  }
  return tables;
}

/** The engine fields a report may cite. */
function reportFields(input: BundleInput): ReportField[] {
  const fields: ReportField[] = [{ path: 'project.targets', value: input.inputs.targets.length }];
  if (input.design !== undefined) {
    fields.push(
      { path: 'design.totalSatellites', value: input.design.totalSatellites },
      { path: 'orbit.altitudeKm', value: input.design.altitudeKm, unit: 'km' },
      { path: 'orbit.inclinationDeg', value: input.design.inclinationDeg, unit: 'deg' },
      { path: 'design.planes', value: input.design.planes },
      { path: 'design.perPlane', value: input.design.perPlane },
    );
  }
  return fields;
}

/** The report sections, in reading order. */
function reportSections(input: BundleInput): ReportSection[] {
  const sections: ReportSection[] = [
    {
      id: 'summary',
      heading: 'Summary',
      body:
        input.design === undefined
          ? 'This project has {{project.targets}} targets and no design yet.'
          : 'The recommended design uses {{design.totalSatellites}} satellites in {{design.planes}} planes of {{design.perPlane}}, at {{orbit.altitudeKm}} and {{orbit.inclinationDeg}}.',
    },
  ];
  return sections;
}

/**
 * Build every export from one design.
 *
 * Design-dependent files are omitted rather than written empty when no design exists: an empty TLE is a
 * file that fails in whatever reads it, and a user who has not sized anything has nothing to export.
 * @param input the project, the design and the epoch
 * @returns one file per format that can be written
 */
export function buildExportBundle(input: BundleInput): BundleFile[] {
  const files: BundleFile[] = [];

  for (const [name, text] of writeCsvBundle(csvTables(input))) {
    files.push({ name, text });
  }

  const fields = reportFields(input);
  const view = buildReport({ audience: 'engineer', sections: reportSections(input), fields });
  const pages = renderReportSvg(view, {
    title: `${input.projectName} report`,
    projectName: input.projectName,
    audience: 'engineer',
  });
  files.push({ name: 'report.svg', text: pages.join('') });
  files.push({ name: `${input.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-report.docx.txt`, text: view.sections.map((section) => `${section.heading}\n${section.body}`).join('\n\n') });

  const design = input.design;
  if (design === undefined) {
    return files;
  }

  // A TLE describes one satellite; the first of the design is the representative the map also draws.
  const tle = formatTle({
    satelliteNumber: 1,
    epochUnixSeconds: input.epochUnixSeconds,
    inclinationDeg: design.inclinationDeg,
    raanDeg: 0,
    argLatDeg: 0,
    altitudeKm: design.altitudeKm,
  });
  files.push({ name: 'design.tle', text: `${tle.line1}\n${tle.line2}\n` });
  // The checksum is part of the file's contract, so a reader can check the bundle did not corrupt it.
  if (tleChecksum(tle.line1) !== Number(tle.line1.slice(68)) || tleChecksum(tle.line2) !== Number(tle.line2.slice(68))) {
    throw new Error('The TLE checksum does not match its own line');
  }

  // Six hours of states at sixty seconds, which is the OEM step the plan asks for. The position is ECEF
  // kilometres, not geodetic degrees: an OEM's X, Y and Z are a frame, and a longitude in that field would
  // be a file that parses and describes nothing.
  const satellites = buildWalker({
    totalSatellites: design.planes * design.perPlane,
    planes: design.planes,
    phasing: 1,
    altitudeKm: design.altitudeKm,
    inclinationDeg: design.inclinationDeg,
  });
  const first = satellites[0];
  const states: OemState[] = [];
  if (first !== undefined) {
    const stepS = 60;
    const at = (offset: number): readonly [number, number, number] => positionEcef(first, input.epochUnixSeconds, offset);
    for (let offset = 0; offset <= 21_600; offset += stepS) {
      const position = at(offset);
      const next = at(offset + stepS);
      states.push({
        epochIso: new Date((input.epochUnixSeconds + offset) * 1_000).toISOString(),
        positionKm: [position[0], position[1], position[2]],
        velocityKmS: [(next[0] - position[0]) / stepS, (next[1] - position[1]) / stepS, (next[2] - position[2]) / stepS],
      });
    }
  }
  if (states.length >= 2) {
    files.push({ name: 'design.oem', text: writeOemKvn({
      objectName: input.projectName,
      objectId: design.id,
      creationIso: new Date(input.epochUnixSeconds * 1_000).toISOString(),
      origin: 'Constellation Planner',
      states,
    }) });
    files.push({ name: 'design.xml', text: writeOemXml({
      objectName: input.projectName,
      objectId: design.id,
      creationIso: new Date(input.epochUnixSeconds * 1_000).toISOString(),
      origin: 'Constellation Planner',
      states,
    }) });
  }

  const kml: KmlInput = {
    name: input.projectName,
    description: 'Static design view: no time elements, per PRD 12.2',
    polygons: input.inputs.targets
      .filter((target): target is typeof target & { radiusKm: number; position: readonly [number, number] } => 'radiusKm' in target && 'position' in target)
      .map((target) => ({
        name: target.name,
        ring: Array.from({ length: 36 }, (_, step) => {
          const angle = (step / 36) * 2 * Math.PI;
          const degrees = target.radiusKm / 111.32;
          return [target.position[0] + degrees * Math.cos(angle), target.position[1] + degrees * Math.sin(angle)] as [number, number];
        }),
      })),
  };
  files.push({ name: 'design.kml', text: writeKml(kml) });

  return files;
}
