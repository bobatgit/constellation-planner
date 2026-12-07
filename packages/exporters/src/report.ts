/**
 * Report view model and template tokens, PRD section 12, work package W8.1, decision D53.
 *
 * A report's numbers come from the engine or they do not appear. Templates carry `{{field.path}}`
 * tokens and no numeric literals, so a figure that is wrong in the report is wrong in the engine,
 * where it can be found and fixed. A literal typed into a template is exactly the invented number this
 * project refuses elsewhere, wearing a PDF.
 */

/** One engine field a report may cite. */
export interface ReportField {
  /** Dotted path, as used in a token. */
  path: string;
  /** The value the engine produced. */
  value: number | string;
  /** Unit shown beside the value, when it has one. */
  unit?: string;
}

/** The audiences PRD 6.3 and 12 distinguish. */
export type ReportAudience = 'engineer' | 'business' | 'hobbyist';

/** One section of a report. */
export interface ReportSection {
  /** Section id, for the record. */
  id: string;
  /** Heading. */
  heading: string;
  /** Body, with tokens. */
  body: string;
}

/** A resolved section. */
export interface ResolvedSection {
  /** Section id. */
  id: string;
  /** Heading. */
  heading: string;
  /** Body, with every token replaced. */
  body: string;
  /** The paths this section cited. */
  cited: string[];
}

/** The report, ready to render. */
export interface ReportView {
  /** Audience it was built for. */
  audience: ReportAudience;
  /** Sections, in order. */
  sections: ResolvedSection[];
  /** Every path the report cited, in order of first use. */
  cited: string[];
}

/** The token pattern. */
const TOKEN = /\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g;

/**
 * Find the tokens in a template.
 * @param template the text
 * @returns the paths, in order
 */
export function tokensIn(template: string): string[] {
  return [...template.matchAll(TOKEN)].map((match) => match[1] as string);
}

/**
 * Resolve a template against engine fields.
 *
 * An unknown token is an error rather than a blank: a report with a gap reads as if the figure did not
 * matter, and a figure that was supposed to be there and is missing is worse than a refusal.
 * @param template the text with tokens
 * @param fields the engine fields
 * @returns the text with every token replaced
 */
export function resolveTokens(template: string, fields: readonly ReportField[]): string {
  const byPath = new Map(fields.map((field) => [field.path, field]));
  return template.replace(TOKEN, (_whole, path: string) => {
    const field = byPath.get(path);
    if (field === undefined) {
      throw new Error(`No engine field for token {{${path}}}`);
    }
    return field.unit === undefined ? String(field.value) : `${field.value} ${field.unit}`;
  });
}

/**
 * Find numeric literals a template carries outside its tokens.
 *
 * This is the mechanical form of D53: a template either cites the engine or contains a number somebody
 * typed, and the second kind is a claim with no source.
 * @param template the text
 * @returns the literal fragments found, empty when the template is clean
 */
export function literalsIn(template: string): string[] {
  const withoutTokens = template.replace(TOKEN, ' ');
  return [...withoutTokens.matchAll(/\d+(?:[.,]\d+)?/g)].map((match) => match[0]);
}

/** How many sections an audience reads; the engineer reads all of them. */
const AUDIENCE_DEPTH: Record<ReportAudience, number> = {
  business: 1,
  hobbyist: 2,
  engineer: Number.POSITIVE_INFINITY,
};

/**
 * Build the report for one audience.
 *
 * Business reads the summary, the hobbyist the summary and the design, and the engineer everything; the
 * depth is a property of the audience rather than of the sections, so the same sections serve all three.
 * @param options audience, sections and engine fields
 * @returns the resolved report
 */
export function buildReport(options: {
  audience: ReportAudience;
  sections: readonly ReportSection[];
  fields: readonly ReportField[];
}): ReportView {
  const depth = AUDIENCE_DEPTH[options.audience];
  const sections: ResolvedSection[] = [];
  const cited: string[] = [];
  options.sections.slice(0, depth).forEach((section) => {
    const paths = tokensIn(section.body);
    for (const path of paths) {
      if (!cited.includes(path)) {
        cited.push(path);
      }
    }
    sections.push({
      id: section.id,
      heading: section.heading,
      body: resolveTokens(section.body, options.fields),
      cited: paths,
    });
  });
  return { audience: options.audience, sections, cited };
}

/**
 * Check a set of templates for literals, so a build fails rather than shipping a typed number.
 * @param sections the templates
 * @returns one message per template that carries a literal
 */
export function checkTemplates(sections: readonly ReportSection[]): string[] {
  const problems: string[] = [];
  for (const section of sections) {
    const literals = literalsIn(section.body);
    if (literals.length > 0) {
      problems.push(`${section.id} carries literals outside its tokens: ${literals.join(', ')}`);
    }
  }
  return problems;
}
