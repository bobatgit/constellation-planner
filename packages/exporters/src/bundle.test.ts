import { describe, expect, it } from 'vitest';
import type { ProjectInputs } from '@cp/schema';
import { buildExportBundle, type BundleInput } from './bundle';
import { tleChecksum } from './tle';

/**
 * W8.7: one bundle from one design, so the files cannot disagree with each other. The checks are the ones
 * a reader would make: every expected file present, the TLE lines valid, the OEM in a frame rather than in
 * degrees, and the static KML without time.
 */

const inputs = {
  targets: [
    { id: 't1', name: 'Zurich', kind: 'point', position: [8.54, 47.37], priority: 'must' },
    {
      id: 't2',
      name: 'Bern area',
      kind: 'circle',
      position: [7.45, 46.95],
      radiusKm: 20,
      priority: 'should',
    },
  ],
  coverage: { mode: 'continuous', nInView: 1 },
  orbit: { class: 'auto' },
  decision: {
    ranking: ['mustTargets', 'coverageType', 'throughput', 'terminalClass', 'orbitClass', 'frequency', 'shouldTargets'],
    weights: { satellites: 0.25, mass: 0.25, margin: 0.25, latency: 0.25 },
    audience: 'engineer',
  },
} as unknown as ProjectInputs;

const design = {
  id: 'LEO-550-53',
  planes: 6,
  perPlane: 11,
  altitudeKm: 550,
  inclinationDeg: 53,
  totalSatellites: 66,
};

const bundle = (withDesign: boolean): BundleInput => ({
  inputs,
  ...(withDesign ? { design } : {}),
  epochUnixSeconds: 1_797_000_000,
  projectName: 'North Sea',
});

describe('the files', () => {
  const files = buildExportBundle(bundle(true));
  const names = files.map((file) => file.name);

  it('includes the CSV tables, the report, the TLE, both OEM formats and the KML', () => {
    expect(names).toContain('targets.csv');
    expect(names).toContain('design.csv');
    expect(names.some((name) => name.startsWith('report'))).toBe(true);
    expect(names).toContain('design.tle');
    expect(names).toContain('design.oem');
    expect(names).toContain('design.xml');
    expect(names).toContain('doc.kml');
    expect(names).toContain('design.kmz');
  });

  it('writes no empty file', () => {
    for (const file of files) {
      const size = file.bytes === undefined ? file.text.length : file.bytes.length;
      expect(size).toBeGreaterThan(0);
    }
  });

  it('writes the KMZ as an archive rather than as text', () => {
    const kmz = files.find((file) => file.name === 'design.kmz');
    expect(kmz?.bytes).toBeDefined();
    expect(kmz?.text).toBe('');
    expect([...(kmz?.bytes ?? []).slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });

  it('writes no file whose extension claims a format it is not', () => {
    for (const file of files) {
      expect(file.name.endsWith('.docx')).toBe(false);
      expect(file.name.endsWith('.docx.txt')).toBe(false);
    }
  });

  it('writes each report page as its own document', () => {
    const reports = files.filter((file) => file.name.startsWith('report'));
    for (const report of reports) {
      expect((report.text.match(/<svg /g) ?? []).length).toBe(1);
    }
  });
});

describe('the TLE in the bundle', () => {
  const tle = buildExportBundle(bundle(true)).find((file) => file.name === 'design.tle')?.text ?? '';
  const [line1 = '', line2 = ''] = tle.split('\n');

  it('has two lines of sixty-nine characters', () => {
    expect(line1).toHaveLength(69);
    expect(line2).toHaveLength(69);
  });

  it('carries valid checksums', () => {
    expect(tleChecksum(line1)).toBe(Number(line1.slice(68)));
    expect(tleChecksum(line2)).toBe(Number(line2.slice(68)));
  });
});

describe('the OEM in the bundle', () => {
  const oem = buildExportBundle(bundle(true)).find((file) => file.name === 'design.oem')?.text ?? '';

  it('names its frame and time system', () => {
    expect(oem).toContain('REF_FRAME = EME2000');
    expect(oem).toContain('TIME_SYSTEM = UTC');
  });

  it('writes positions in kilometres, not degrees', () => {
    // A longitude printed as a position would be smaller than 181; a satellite radius is thousands of km.
    const stateLine = oem.split('\n').find((line) => /^\d{4}-\d{2}-\d{2}T/.test(line) && line.trim().split(/\s+/).length === 7);
    expect(stateLine).toBeDefined();
    const x = Number((stateLine as string).split(/\s+/)[1]);
    expect(Math.abs(x)).toBeGreaterThan(1_000);
    expect(Math.abs(x)).toBeLessThan(100_000);
  });

  it('gives a velocity near orbital speed with almost no radial part', () => {
    const stateLine = oem.split('\n').find((line) => /^\d{4}-\d{2}-\d{2}T/.test(line) && line.trim().split(/\s+/).length === 7);
    const parts = (stateLine as string).split(/\s+/).map(Number);
    const position = [parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 0];
    const velocity = [parts[4] ?? 0, parts[5] ?? 0, parts[6] ?? 0];
    const radius = Math.hypot(...(position as [number, number, number]));
    const radial = (position[0]! * velocity[0]! + position[1]! * velocity[1]! + position[2]! * velocity[2]!) / radius;
    // A central difference leaves a radial component near zero; a sixty-second forward difference does not.
    expect(Math.abs(radial)).toBeLessThan(0.02);
  });

  it('gives a velocity near orbital speed', () => {
    const stateLine = oem.split('\n').find((line) => /^\d{4}-\d{2}-\d{2}T/.test(line) && line.trim().split(/\s+/).length === 7);
    const speed = Math.hypot(
      Number((stateLine as string).split(/\s+/)[4]),
      Number((stateLine as string).split(/\s+/)[5]),
      Number((stateLine as string).split(/\s+/)[6]),
    );
    // Circular at 550 km is about 7.6 km/s.
    expect(speed).toBeGreaterThan(6.5);
    expect(speed).toBeLessThan(8.5);
  });
});

describe('the KML in the bundle', () => {
  const kml = buildExportBundle(bundle(true)).find((file) => file.name === 'doc.kml')?.text ?? '';

  it('has no time element, because it is the static export', () => {
    expect(kml).not.toContain('<TimeStamp');
    expect(kml).not.toContain('<TimeSpan');
  });

  it('draws the circle target as a placemark', () => {
    expect(kml).toContain('<name>Bern area</name>');
  });
});

describe('without a design', () => {
  const files = buildExportBundle(bundle(false));
  const names = files.map((file) => file.name);

  it('writes the inputs and the report', () => {
    expect(names).toContain('targets.csv');
    expect(names).toContain('report.svg');
  });

  it('omits the design-dependent files rather than writing them empty', () => {
    expect(names).not.toContain('design.tle');
    expect(names).not.toContain('design.oem');
    expect(names).not.toContain('doc.kml');
    expect(names).not.toContain('design.kmz');
  });

  it('says in the report that there is no design yet', () => {
    const report = files.find((file) => file.name === 'report.svg')?.text ?? '';
    expect(report).toContain('no design yet');
  });
});

describe('the exporter describes the design it was given', () => {
  it('writes the supplied element set rather than a reconstruction', () => {
    const elements = [
      { id: 'S101', raanDeg: 10, argLatDeg: 20 },
      { id: 'S102', raanDeg: 30, argLatDeg: 40 },
    ];
    const files = buildExportBundle({ ...bundle(true), elements });
    const tle = files.find((file) => file.name === 'design.tle')?.text ?? '';
    const line2s = tle.split('\n').filter((line) => line.startsWith('2 '));
    expect(line2s).toHaveLength(2);
    // The RAAN field is columns 18 to 25, and the mean anomaly columns 44 to 51.
    expect(Number(line2s[0]?.slice(17, 25))).toBeCloseTo(10, 3);
    expect(Number(line2s[1]?.slice(17, 25))).toBeCloseTo(30, 3);
    expect(Number(line2s[0]?.slice(43, 51))).toBeCloseTo(20, 3);
  });

  it('falls back to the reconstruction when no elements are supplied', () => {
    const tle = buildExportBundle(bundle(true)).find((file) => file.name === 'design.tle')?.text ?? '';
    expect(tle.split('\n').filter((line) => line.startsWith('2 ')).length).toBe(design.totalSatellites);
  });
});
