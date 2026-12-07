/**
 * Animated KML, PRD sections 12 and 12.2, work package W8.6, decision D56.
 *
 * An animated file grows with the number of states, and the import limit is a hard stop rather than a
 * warning. So the size is computed from the text before the file is offered: the time step is widened
 * and the tracks thinned until the estimate fits, and what was given up is reported rather than hidden.
 */

import { coarsenRing, escapeKml, type Ring } from './kmz';

/** One sample of one track. */
export interface TrackSample {
  /** Epoch, ISO 8601 in UTC. */
  timeIso: string;
  /** Longitude, degrees. */
  lonDeg: number;
  /** Latitude, degrees. */
  latDeg: number;
}

/** One animated track. */
export interface AnimatedTrack {
  /** Name shown in the places panel. */
  name: string;
  /** Samples in time order. */
  samples: readonly TrackSample[];
}

/** What the writer needs. */
export interface AnimatedInput {
  /** Document name. */
  name: string;
  /** Tracks. */
  tracks: readonly AnimatedTrack[];
  /** States per frame before any thinning; 1 keeps every sample. */
  stride?: number;
  /** Ring to draw at the last sample of each track, when a footprint is wanted. */
  footprints?: readonly { name: string; ring: Ring }[];
}

/** What the writer produced. */
export interface AnimatedResult {
  /** The KML text. */
  kml: string;
  /** Its size in bytes, as UTF-8. */
  bytes: number;
  /** The stride actually used. */
  stride: number;
  /** True when the input had to be thinned to fit. */
  coarsened: boolean;
}

/**
 * The size of a string as UTF-8.
 *
 * Computed from the text rather than from a character count, because a degree sign or a non-ASCII place
 * name costs more than one byte and the limit is a byte count.
 * @param text the text
 * @returns the byte length
 */
export function utf8Bytes(text: string): number {
  // Counted from the code points rather than with a platform encoder, so the figure does not depend on
  // which runtime is asking and the package needs no ambient globals.
  let bytes = 0;
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    bytes += code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
  }
  return bytes;
}

/**
 * Write the animated KML at one stride.
 * @param input the tracks
 * @param stride states per frame
 * @returns the KML text
 */
export function writeAnimatedKml(input: AnimatedInput, stride: number): string {
  const tracks = input.tracks
    .map((track) => {
      const samples = track.samples.filter((_, index) => index % stride === 0);
      const whens = samples.map((sample) => `<when>${escapeKml(sample.timeIso)}</when>`).join('');
      const coords = samples
        .map((sample) => `<gx:coord>${sample.lonDeg.toFixed(6)} ${sample.latDeg.toFixed(6)} 0</gx:coord>`)
        .join('');
      return `    <Placemark>
      <name>${escapeKml(track.name)}</name>
      <styleUrl>#track</styleUrl>
      <gx:Track>
        ${whens}
        ${coords}
      </gx:Track>
    </Placemark>`;
    })
    .join('\n');

  const footprints = (input.footprints ?? [])
    .map(
      (footprint) => `    <Placemark>
      <name>${escapeKml(footprint.name)}</name>
      <styleUrl>#polygon</styleUrl>
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>${footprint.ring.map(([lon, lat]) => `${lon.toFixed(6)},${lat.toFixed(6)},0`).join(' ')}</coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
    </Placemark>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2">
  <Document>
    <name>${escapeKml(input.name)}</name>
    <Style id="track">
      <LineStyle>
        <width>1.5</width>
      </LineStyle>
    </Style>
    <Style id="polygon">
      <PolygonStyle>
        <fill>1</fill>
      </PolygonStyle>
    </Style>
${tracks}
${footprints}
  </Document>
</kml>
`;
}

/**
 * Write an animated KMZ that fits a byte budget.
 *
 * The stride doubles and the footprints coarsen until the estimate fits, and the result says what it
 * gave up. A file that is silently over the limit fails in the user's hands, which is the failure D56
 * exists to prevent.
 * @param input the tracks
 * @param maxBytes the largest acceptable file
 * @returns the written text, its size, the stride used, and whether anything was given up
 */
export function fitAnimatedKml(input: AnimatedInput, maxBytes: number): AnimatedResult {
  if (maxBytes <= 0) {
    throw new Error('Budget must be positive');
  }
  let stride = input.stride ?? 1;
  let footprints = [...(input.footprints ?? [])];
  let coarsened = false;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const kml = writeAnimatedKml({ ...input, footprints }, stride);
    const bytes = utf8Bytes(kml);
    if (bytes <= maxBytes) {
      return { kml, bytes, stride, coarsened };
    }
    coarsened = true;
    // Widen the time step first: halving the states halves the largest part of the file. Only when the
    // stride is already large do the footprints get thinned, which is D56's order.
    if (stride < 64) {
      stride *= 2;
      continue;
    }
    footprints = footprints.map((footprint) => ({ ...footprint, ring: coarsenRing(footprint.ring, 2) }));
  }

  const kml = writeAnimatedKml({ ...input, footprints }, stride);
  return { kml, bytes: utf8Bytes(kml), stride, coarsened };
}
