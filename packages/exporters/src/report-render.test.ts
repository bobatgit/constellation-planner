import { describe, expect, it } from 'vitest';
import { PAGE, renderReportSvg, wrapText } from './report-render';
import type { ReportView } from './report';

/**
 * W8.1's page: text laid out in a fixed page box from the resolved view model, with sections flowing onto
 * further pages rather than being clipped.
 */

const view: ReportView = {
  audience: 'engineer',
  cited: ['design.totalSatellites'],
  sections: [
    { id: 'summary', heading: 'Summary', body: 'The design uses 66 satellites.', cited: ['design.totalSatellites'] },
  ],
};

const options = { title: 'Constellation report', projectName: 'North Sea & Baltic', audience: 'engineer' };

describe('wrapping', () => {
  it('keeps a short line whole', () => {
    expect(wrapText('Short text.', 11, 400)).toEqual(['Short text.']);
  });

  it('breaks a long line into several', () => {
    const text = Array.from({ length: 60 }, () => 'word').join(' ');
    const lines = wrapText(text, 11, 300);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(Math.floor(300 / (11 * 0.55)));
    }
  });

  it('never returns an empty list for a non-empty text', () => {
    expect(wrapText('a', 11, 300).length).toBe(1);
  });
});

describe('the page', () => {
  it('renders one page for a short report', () => {
    const pages = renderReportSvg(view, options);
    expect(pages).toHaveLength(1);
  });

  it('carries the title, the project and the audience', () => {
    const [page] = renderReportSvg(view, options);
    expect(page).toContain('Constellation report');
    expect(page).toContain('engineer view');
  });

  it('uses the page box from the geometry constants', () => {
    const [page] = renderReportSvg(view, options);
    expect(page).toContain(`width="${PAGE.width}"`);
    expect(page).toContain(`height="${PAGE.height}"`);
  });

  it('escapes an ampersand in the project name', () => {
    const [page] = renderReportSvg(view, options);
    expect(page).toContain('North Sea &amp; Baltic');
    expect(page).not.toContain('North Sea & Baltic');
  });

  it('flows a long report onto more than one page', () => {
    const long: ReportView = {
      audience: 'engineer',
      cited: [],
      sections: Array.from({ length: 12 }, (_, index) => ({
        id: `s${index}`,
        heading: `Section ${index}`,
        body: Array.from({ length: 40 }, () => 'word').join(' '),
        cited: [],
      })),
    };
    const pages = renderReportSvg(long, options);
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      expect(page.startsWith('<svg')).toBe(true);
      expect(page.trimEnd().endsWith('</svg>')).toBe(true);
    }
  });
});
