/**
 * Field catalogue for PRD section 2.
 *
 * One entry per input: its unit, its allowed range, the default the app fills
 * in, the readiness level at which it starts to matter, and the message shown
 * when a value is rejected. The table and the forms both read this, so a rule
 * cannot differ between them.
 */

/** Readiness level, PRD section 5.2. */
export type FieldLevel = 'R0' | 'R1' | 'R2' | 'R3';

/** One input field. */
export interface FieldSpec {
  /** Dotted path in the project document. */
  id: string;
  label: string;
  unit: string;
  /** Inclusive minimum, absent when the field is not numeric. */
  min?: number;
  /** Inclusive maximum. */
  max?: number;
  /** Value the app fills in, absent when the input is required. */
  defaultValue?: number | string;
  level: FieldLevel;
  /** True when the schema requires a whole number. */
  integer?: boolean;
  /** Shown when a value is outside the range, PRD section 2. */
  message: string;
  /** One plain sentence saying what the field means and how to choose it. */
  hint: string;
}

/** True when the app cannot produce a result until the user supplies this field. */
export function isRequired(field: FieldSpec): boolean {
  return field.defaultValue === undefined;
}

/** Every input in PRD sections 2.1 to 2.7. */
export const FIELDS: readonly FieldSpec[] = [
  { id: 'targets.radiusKm', label: 'Point radius', unit: 'km', min: 0, max: 2000, defaultValue: 0, level: 'R0', hint: 'How far around the point a link must be possible.', message: 'Radius must be between 0 and 2000 km.' },
  { id: 'targets.widthKm', label: 'Corridor width', unit: 'km', min: 1, max: 2000, defaultValue: 100, level: 'R0', hint: 'How wide the corridor is, measured across it.', message: 'Width must be between 1 and 2000 km.' },
  { id: 'targets.polygon.vertices', label: 'Polygon vertices', unit: 'count', min: 3, max: 2000, level: 'R0', hint: 'The corners of the area you drew.', message: 'A polygon needs between 3 and 2000 vertices.' },
  { id: 'targets.priority', label: 'Target priority', unit: 'must or should', level: 'R1', hint: 'Must is served first; Should gives way when capacity is short.', message: 'Priority is Must or Should.' },
  { id: 'targets.demand', label: 'Per-target demand', unit: 'users or bps', min: 0, level: 'R3', hint: 'Traffic this target needs, if you know it.', message: 'Demand cannot be negative.' },
  { id: 'minElevationDeg', label: 'Minimum elevation angle', unit: 'deg', min: 0, max: 60, level: 'R1', hint: 'Shallow angles reach further but lose more to hills and buildings.', message: 'Elevation must be between 0 and 60 degrees.' },
  { id: 'coverage.nInView', label: 'Satellites in view', unit: 'count', min: 1, max: 6, defaultValue: 1, level: 'R1', integer: true, hint: 'How many satellites must see the target at the same moment.', message: 'Satellites in view must be a whole number between 1 and 6.' },
  { id: 'coverage.maxGapMin', label: 'Maximum gap', unit: 'min', min: 10, max: 1440, defaultValue: 30, level: 'R1', hint: 'The longest a target may wait between passes.', message: 'Maximum gap must be between 10 and 1440 minutes.' },
  { id: 'coverage.minContactMin', label: 'Minimum contact time', unit: 'min', min: 0.5, max: 1440, defaultValue: 2, level: 'R1', hint: 'How long one pass must last before it counts.', message: 'Minimum contact must be between 0.5 and 1440 minutes.' },
  { id: 'orbit.class', label: 'Orbit class', unit: 'auto, LEO, MEO or GEO', level: 'R1', hint: 'Let auto choose, or force low, medium or geostationary.', message: 'Choose Auto, LEO, MEO or GEO.' },
  { id: 'comms.linkType', label: 'Link type', unit: 'bent-pipe, direct-to-device or store-and-forward', level: 'R2', hint: 'Bent-pipe relays through a gateway; direct-to-device talks to handsets; store-and-forward waits and delivers.', message: 'Choose a link type.' },
  { id: 'terminal.class', label: 'Terminal class', unit: 'handheld to VSAT', level: 'R2', hint: 'Sets the antenna size and power, which bound the link.', message: 'Choose a terminal class.' },
  { id: 'orbit.altitudeKm', label: 'Orbit altitude', unit: 'km', min: 300, max: 35_786, level: 'R1', hint: 'Height above the ground. Higher covers more and needs more power.', message: 'Altitude must be between 300 and 35786 km.' },
  { id: 'orbit.inclinationDeg', label: 'Orbit inclination', unit: 'deg', min: 0, max: 180, level: 'R1', hint: 'How far north and south the orbit reaches. At least your highest target latitude.', message: 'Inclination must be between 0 and 180 degrees.' },
  { id: 'orbit.designLifeYr', label: 'Design life', unit: 'yr', min: 0.5, max: 30, level: 'R1', hint: 'How long the satellite must work, which drives propellant.', message: 'Design life must be between 0.5 and 30 years.' },
  { id: 'comms.downlinkMHz', label: 'Downlink centre', unit: 'MHz', min: 100, max: 75_000, level: 'R2', hint: 'Centre of the band the satellite transmits in.', message: 'Downlink must be between 100 and 75000 MHz.' },
  { id: 'comms.uplinkMHz', label: 'Uplink centre', unit: 'MHz', min: 100, max: 75_000, level: 'R2', hint: 'Centre of the band the satellite receives on.', message: 'Uplink must be between 100 and 75000 MHz.' },
  { id: 'comms.channelMHz', label: 'Channel width', unit: 'MHz', min: 0.01, max: 3000, level: 'R2', hint: 'Width of one channel. Wider carries more and needs more power.', message: 'Channel width must be between 0.01 and 3000 MHz.' },
  { id: 'comms.throughput.bps', label: 'Throughput needed', unit: 'bps', min: 1, max: 1e12, level: 'R2', hint: 'Data rate the link must deliver.', message: 'Throughput must be greater than zero.' },
  { id: 'comms.users', label: 'Number of users', unit: 'count', min: 1, max: 1e9, level: 'R3', integer: true, hint: 'How many users share the capacity.', message: 'Users must be a whole number of at least 1.' },
  { id: 'comms.activity', label: 'Peak activity factor', unit: '%', min: 1, max: 100, defaultValue: 20, level: 'R3', hint: 'Share of those users active at the busiest moment.', message: 'Activity must be between 1 and 100 percent.' },
  { id: 'comms.availabilityPct', label: 'Link availability', unit: '%', min: 90, max: 99.99, defaultValue: 99.5, level: 'R2', hint: 'Share of the time the link must meet its target.', message: 'Availability must be between 90 and 99.99 percent.' },
  { id: 'comms.storeForward.mbPerTerminalDay', label: 'Store-and-forward data', unit: 'MB per terminal per day', min: 0, level: 'R3', hint: 'Data each terminal sends in a day.', message: 'Data volume cannot be negative.' },
  { id: 'comms.storeForward.maxLatencyMin', label: 'Store-and-forward latency', unit: 'min', min: 1, max: 1440, defaultValue: 90, level: 'R3', hint: 'Longest wait allowed before the data arrives.', message: 'Latency must be between 1 and 1440 minutes.' },
  { id: 'decision.audience', label: 'Audience', unit: 'engineer, business or hobbyist', level: 'R1', hint: 'How much working the results show.', message: 'Choose an audience mode.' },
];

/** The catalogue indexed by field id. */
export const FIELDS_BY_ID: ReadonlyMap<string, FieldSpec> = new Map(FIELDS.map((field) => [field.id, field]));

/** Result of checking one value. */
export interface FieldCheck {
  ok: boolean;
  message: string | undefined;
}

/**
 * Check one value against its field spec.
 * @param id field id, for example `orbit.altitudeKm`
 * @param value the value to check
 * @returns the check result; an unknown field is a programming error
 */
export function checkField(id: string, value: number | string | undefined): FieldCheck {
  const spec = FIELDS_BY_ID.get(id);
  if (spec === undefined) {
    throw new Error(`Unknown field ${id}`);
  }
  if (value === undefined || value === '') {
    return { ok: true, message: undefined };
  }
  if (typeof value === 'number') {
    if (Number.isNaN(value)) {
      return { ok: false, message: spec.message };
    }
    if (spec.integer === true && !Number.isInteger(value)) {
      return { ok: false, message: spec.message };
    }
    if (spec.min !== undefined && value < spec.min) {
      return { ok: false, message: spec.message };
    }
    if (spec.max !== undefined && value > spec.max) {
      return { ok: false, message: spec.message };
    }
  }
  return { ok: true, message: undefined };
}

/**
 * The value a form starts from, PRD section 2.
 * @param id field id
 * @returns the default, or undefined when the input is required
 */
export function defaultFor(id: string): number | string | undefined {
  return FIELDS_BY_ID.get(id)?.defaultValue;
}
