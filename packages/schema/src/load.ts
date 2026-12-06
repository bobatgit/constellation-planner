import { utf8ByteLength } from './json';
import { ProjectSchema, MAX_PROJECT_BYTES, type Project } from './project';
import { migrateProject } from './migrations';
import { preserveUnknown } from './unknown';

/** The project file exceeds the size limit. */
export class ProjectTooLargeError extends Error {
  constructor(sizeBytes: number, limitBytes: number) {
    super(`Project file is ${sizeBytes} bytes, above the ${limitBytes} byte limit`);
    this.name = 'ProjectTooLargeError';
  }
}

/** Options for the text loader. */
export interface LoadOptions {
  /** Size limit in bytes. Defaults to the PRD limit of 50 MB. */
  maxBytes?: number;
}

/**
 * Read a `.cplan` file: check the size, parse JSON, migrate and validate.
 * @param text file contents
 * @param options loader options
 * @returns the validated project
 */
export function parseProjectText(text: string, options: LoadOptions = {}): Project {
  const limitBytes = options.maxBytes ?? MAX_PROJECT_BYTES;
  const sizeBytes = utf8ByteLength(text);
  if (sizeBytes > limitBytes) {
    throw new ProjectTooLargeError(sizeBytes, limitBytes);
  }
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new SyntaxError(`Project file is not valid JSON: ${reason}`, { cause: error });
  }
  return migrateProject(doc).project;
}

/**
 * Validate a document that is already at the current schema version.
 * @param doc parsed JSON
 * @returns the validated project with unknown fields kept
 */
export function parseProjectDocument(doc: unknown): Project {
  return preserveUnknown(ProjectSchema.parse(doc), doc);
}

/**
 * Write a project as pretty JSON with a trailing newline.
 * @param project validated project
 * @returns file text
 */
export function serializeProject(project: Project): string {
  return `${JSON.stringify(project, null, 2)}\n`;
}
