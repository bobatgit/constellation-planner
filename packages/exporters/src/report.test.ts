import { describe, expect, it } from 'vitest';
import {
  buildReport,
  checkTemplates,
  literalsIn,
  resolveTokens,
  tokensIn,
  type ReportField,
  type ReportSection,
} from './report';

/**
 * P8-7: every number in a report is a token bound to an engine field, and a template that carries a
 * number somebody typed fails the check. D53's point is that the check is mechanical.
 */

const fields: ReportField[] = [
  { path: 'design.totalSatellites', value: 66 },
  { path: 'orbit.altitudeKm', value: 550, unit: 'km' },
  { path: 'orbit.inclinationDeg', value: 53, unit: 'deg' },
  { path: 'link.marginDb', value: 3.2, unit: 'dB' },
];

const sections: ReportSection[] = [
  { id: 'summary', heading: 'Summary', body: 'The design uses {{design.totalSatellites}} satellites.' },
  { id: 'orbit', heading: 'Orbit', body: 'At {{orbit.altitudeKm}} and {{orbit.inclinationDeg}}.' },
  { id: 'link', heading: 'Link', body: 'The margin is {{link.marginDb}}.' },
  { id: 'appendix', heading: 'Appendix', body: 'Everything else.' },
];

describe('tokens', () => {
  it('finds the paths in order, including repeats', () => {
    expect(tokensIn('{{a.b}} then {{c.d}} then {{a.b}}')).toEqual(['a.b', 'c.d', 'a.b']);
  });

  it('resolves a token to its value and unit', () => {
    expect(resolveTokens('At {{orbit.altitudeKm}}.', fields)).toBe('At 550 km.');
  });

  it('refuses an unknown token rather than leaving a gap', () => {
    expect(() => resolveTokens('At {{orbit.altitudeKM}}.', fields)).toThrow(/orbit\.altitudeKM/);
  });
});

describe('literals', () => {
  it('finds a number typed into a template', () => {
    expect(literalsIn('It uses 66 satellites.')).toEqual(['66']);
  });

  it('does not mistake a token for a literal', () => {
    expect(literalsIn('It uses {{design.totalSatellites}} satellites.')).toEqual([]);
  });

  it('finds a decimal literal', () => {
    expect(literalsIn('The margin is 3.2 dB.')).toEqual(['3.2']);
  });

  it('reports each offending section', () => {
    const problems = checkTemplates([
      { id: 'clean', heading: 'Clean', body: '{{link.marginDb}}' },
      { id: 'dirty', heading: 'Dirty', body: 'The margin is 3.2 dB.' },
    ]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^dirty /);
  });
});

describe('audience depth', () => {
  it('gives business the summary only', () => {
    const report = buildReport({ audience: 'business', sections, fields });
    expect(report.sections.map((section) => section.id)).toEqual(['summary']);
  });

  it('gives the hobbyist two sections and the engineer all of them', () => {
    expect(buildReport({ audience: 'hobbyist', sections, fields }).sections).toHaveLength(2);
    expect(buildReport({ audience: 'engineer', sections, fields }).sections).toHaveLength(4);
  });

  it('lists each cited path once, in first-use order', () => {
    const report = buildReport({
      audience: 'engineer',
      sections: [
        { id: 'a', heading: 'A', body: '{{link.marginDb}} and {{orbit.altitudeKm}}' },
        { id: 'b', heading: 'B', body: '{{link.marginDb}}' },
      ],
      fields,
    });
    expect(report.cited).toEqual(['link.marginDb', 'orbit.altitudeKm']);
  });

  it('records what each section cited', () => {
    const report = buildReport({ audience: 'business', sections, fields });
    expect(report.sections[0]?.cited).toEqual(['design.totalSatellites']);
  });
});
