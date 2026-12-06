import { hashInputs } from '@cp/engine';
import { parseProjectText, serializeProject, type Project } from '@cp/schema';

/**
 * `.cplan` save and load, PRD section 11.
 *
 * A file is the serialised project document, validated on the way in and
 * migrated if it was written by an older schema. When the file carries results,
 * the inputs hash is recomputed and compared, so a file edited by hand cannot
 * claim results that do not belong to its inputs.
 */

/** Result of reading a file. */
export interface ImportOutcome {
  project: Project;
  /** True when stored results still match the inputs that produced them. */
  resultsTrustworthy: boolean;
}

/**
 * File name for a project, safe on every platform.
 * @param name project name
 * @returns the file name with the project extension
 */
export function cplanFileName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug === '' ? 'project' : slug}.cplan`;
}

/**
 * Serialise a project for download.
 * @param project the project
 * @returns the file text
 */
export function exportProject(project: Project): string {
  return serializeProject(project);
}

/**
 * Read a project file.
 * @param text file contents
 * @returns the project and whether its results still match its inputs
 */
export function importProject(text: string): ImportOutcome {
  const project = parseProjectText(text);
  if (project.results === undefined) {
    return { project, resultsTrustworthy: true };
  }
  const recomputed = hashInputs(project.inputs);
  return { project, resultsTrustworthy: recomputed === project.results.inputsHash };
}

/**
 * Round trip a project through the file format, for tests and for the save
 * button.
 * @param project the project
 * @returns the project as read back from its own file
 */
export function roundTrip(project: Project): ImportOutcome {
  return importProject(exportProject(project));
}
