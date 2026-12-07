/**
 * Orbit ephemeris writer, PRD section 12, work package W8.4.
 *
 * The OEM is the honest artefact of this application's model: a J2 mean-element ephemeris, not a
 * precise orbit. The header says so, because a reader who assumes a high-fidelity file would be wrong
 * about every number in it. Both CCSDS formats are written from the same states, so they cannot
 * disagree.
 */

/** One state vector. */
export interface OemState {
  /** Epoch, ISO 8601 in UTC. */
  epochIso: string;
  /** Position in kilometres, EME2000. */
  positionKm: readonly [number, number, number];
  /** Velocity in kilometres per second, EME2000. */
  velocityKmS: readonly [number, number, number];
}

/** What an OEM needs. */
export interface OemInput {
  /** Object name, printed in the header. */
  objectName: string;
  /** Object id, for example an international designator. */
  objectId: string;
  /** Creation time, ISO 8601. */
  creationIso: string;
  /** Originator, for the record. */
  origin: string;
  /** States in time order. */
  states: readonly OemState[];
  /** Free-text comment lines, one of which must state the force model. */
  comments?: readonly string[];
}

/** The force-model sentence every OEM from this application carries. */
export const FORCE_MODEL_COMMENT =
  'Force model: two-body with J2 secular rates; positions are mean-element derived and are not a precise orbit.';

/**
 * Formats a number for a state vector line.
 * @param value the value
 * @returns a fixed-width decimal string
 */
function number(value: number): string {
  return value.toFixed(9);
}

/**
 * Write the OEM in KVN.
 * @param input the ephemeris
 * @returns the file text
 */
export function writeOemKvn(input: OemInput): string {
  const states = input.states;
  if (states.length < 2) {
    throw new Error('An ephemeris needs at least two states');
  }
  const first = states[0] as OemState;
  const last = states[states.length - 1] as OemState;
  const comments = [FORCE_MODEL_COMMENT, ...(input.comments ?? [])];

  const lines: string[] = [
    'CCSDS_OEM_VERS = 2.0',
    `CREATION_DATE = ${input.creationIso}`,
    `ORIGINATOR = ${input.origin}`,
    'META_START',
    `OBJECT_NAME = ${input.objectName}`,
    `OBJECT_ID = ${input.objectId}`,
    'CENTER_NAME = EARTH',
    'REF_FRAME = EME2000',
    'TIME_SYSTEM = UTC',
    `START_TIME = ${first.epochIso}`,
    `STOP_TIME = ${last.epochIso}`,
    'INTERPOLATION = HERMITE',
    'INTERPOLATION_DEGREE = 3',
    ...comments.map((comment) => `COMMENT ${comment}`),
    'META_STOP',
    '',
  ];
  for (const state of states) {
    lines.push(
      `${state.epochIso} ${number(state.positionKm[0])} ${number(state.positionKm[1])} ${number(state.positionKm[2])} ` +
        `${number(state.velocityKmS[0])} ${number(state.velocityKmS[1])} ${number(state.velocityKmS[2])}`,
    );
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Escape text for XML text content.
 * @param value the text
 * @returns the escaped text
 */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Write the OEM in XML, in the CCSDS element names.
 * @param input the ephemeris
 * @returns the file text
 */
export function writeOemXml(input: OemInput): string {
  const states = input.states;
  if (states.length < 2) {
    throw new Error('An ephemeris needs at least two states');
  }
  const first = states[0] as OemState;
  const last = states[states.length - 1] as OemState;
  const comments = [FORCE_MODEL_COMMENT, ...(input.comments ?? [])];

  const body = states
    .map(
      (state) => `        <stateVector>
          <EPOCH>${escapeXml(state.epochIso)}</EPOCH>
          <X units="km">${number(state.positionKm[0])}</X>
          <Y units="km">${number(state.positionKm[1])}</Y>
          <Z units="km">${number(state.positionKm[2])}</Z>
          <VX units="km/s">${number(state.velocityKmS[0])}</VX>
          <VY units="km/s">${number(state.velocityKmS[1])}</VY>
          <VZ units="km/s">${number(state.velocityKmS[2])}</VZ>
        </stateVector>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<ndm xmlns="http://www.ccsds.org/schema/ndm" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <oem id="OEM" version="2.0">
    <header>
      <CREATION_DATE>${escapeXml(input.creationIso)}</CREATION_DATE>
      <ORIGINATOR>${escapeXml(input.origin)}</ORIGINATOR>
    </header>
    <body>
      <segment>
        <metadata>
          <OBJECT_NAME>${escapeXml(input.objectName)}</OBJECT_NAME>
          <OBJECT_ID>${escapeXml(input.objectId)}</OBJECT_ID>
          <CENTER_NAME>EARTH</CENTER_NAME>
          <REF_FRAME>EME2000</REF_FRAME>
          <TIME_SYSTEM>UTC</TIME_SYSTEM>
          <START_TIME>${escapeXml(first.epochIso)}</START_TIME>
          <STOP_TIME>${escapeXml(last.epochIso)}</STOP_TIME>
${comments.map((comment) => `          <COMMENT>${escapeXml(comment)}</COMMENT>`).join('\n')}
        </metadata>
        <data>
          <COMMENT>${escapeXml(FORCE_MODEL_COMMENT)}</COMMENT>
${body}
        </data>
      </segment>
    </body>
  </oem>
</ndm>
`;
}
