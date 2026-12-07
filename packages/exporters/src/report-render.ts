/**
 * Report page rendering, PRD section 12, work package W8.1.
 *
 * The report is rendered as SVG pages, which is what the PDF export wraps: text laid out in a fixed page
 * box, with the sizes and colours chosen here rather than by a browser. Everything on the page comes from
 * the view model, so a figure that is wrong on the page is wrong in the engine, where it can be found.
 */

import { escapeXml } from './oem';
import type { ReportView } from './report';

/** Page geometry, in SVG user units where one unit is one point. */
export const PAGE = { width: 595, height: 842, margin: 48, lineHeight: 16, titleSize: 20, bodySize: 11 } as const;

/** What the renderer needs. */
export interface ReportRenderOptions {
  /** Page title. */
  title: string;
  /** Project name, printed under the title. */
  projectName: string;
  /** Audience, printed so a reader knows the depth they are reading. */
  audience: string;
}

/**
 * Wrap a line of text to a page width.
 *
 * The width estimate is deliberately simple: an average character is a little over half the font size, so
 * a line holds about `width / (size * 0.55)` characters. A renderer that measured every glyph would be
 * more precise and would also need a font, which this package does not have.
 * @param text the text
 * @param size font size in points
 * @param width available width in points
 * @returns the lines
 */
export function wrapText(text: string, size: number, width: number): string[] {
  const perLine = Math.max(8, Math.floor(width / (size * 0.55)));
  const words = text.split(/\s+/).filter((word) => word !== '');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current === '' ? word : `${current} ${word}`;
    if (candidate.length > perLine && current !== '') {
      lines.push(current);
      current = word;
      continue;
    }
    current = candidate;
  }
  if (current !== '') {
    lines.push(current);
  }
  return lines;
}

/**
 * Render the report as one or more SVG pages.
 *
 * Sections flow down a page and start a new page when the body would run past the bottom margin, so a long
 * report is several pages rather than one clipped one.
 * @param view the resolved report
 * @param options title and audience
 * @returns one SVG string per page
 */
export function renderReportSvg(view: ReportView, options: ReportRenderOptions): string[] {
  const usable = PAGE.width - PAGE.margin * 2;
  type Block = { text: string; size: number; gapBefore: number };
  const blocks: Block[] = [
    { text: options.title, size: PAGE.titleSize, gapBefore: 0 },
    { text: `${options.projectName} — ${options.audience} view`, size: PAGE.bodySize, gapBefore: 4 },
  ];
  for (const section of view.sections) {
    blocks.push({ text: section.heading, size: PAGE.bodySize + 3, gapBefore: 16 });
    for (const line of wrapText(section.body, PAGE.bodySize, usable)) {
      blocks.push({ text: line, size: PAGE.bodySize, gapBefore: 0 });
    }
  }

  const pages: string[] = [];
  let y = PAGE.margin;
  let body: string[] = [];

  const flush = (): void => {
    pages.push(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.width}" height="${PAGE.height}" viewBox="0 0 ${PAGE.width} ${PAGE.height}">
  <rect width="${PAGE.width}" height="${PAGE.height}" fill="#ffffff"/>
${body.join('\n')}
</svg>
`,
    );
    body = [];
    y = PAGE.margin;
  };

  for (const block of blocks) {
    const advance = block.size + PAGE.lineHeight - PAGE.bodySize + block.gapBefore;
    if (y + advance > PAGE.height - PAGE.margin) {
      flush();
    }
    y += block.gapBefore;
    body.push(
      `  <text x="${PAGE.margin}" y="${y + block.size}" font-family="Helvetica, Arial, sans-serif" font-size="${block.size}" fill="#111111">${escapeXml(block.text)}</text>`,
    );
    y += block.size + 4;
  }
  if (body.length > 0) {
    flush();
  }
  return pages;
}
