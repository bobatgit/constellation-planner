/**
 * CZML writer, PRD section 10.1, work package W6.5, decision D46.
 *
 * CZML is the interchange format: the animated KMZ export and anything else that reads a
 * timeline use it, while the live globe draws engine positions directly. The writer therefore
 * lives in the exporters package, not in the viewer.
 *
 * The output is plain JSON in the order CZML expects: the document packet first, then one
 * packet per satellite. Times are seconds from the epoch, which is what CZML's `epoch` form
 * means, so a consumer never has to parse a date per sample.
 */

/** One satellite's samples, in time order. */
export interface CzmlTrack {
  /** Packet id, stable across exports. */
  id: string;
  /** Samples; `offsetS` is seconds from the export epoch. */
  samples: ReadonlyArray<{
    offsetS: number;
    lonDeg: number;
    latDeg: number;
    altitudeM: number;
  }>;
}

/** What the writer needs. */
export interface CzmlOptions {
  /** Epoch as an ISO 8601 string, written into every packet that needs it. */
  epochIso: string;
  /** Span covered, seconds. */
  spanS: number;
  /** Sampling step, seconds; also the clock's multiplier denominator. */
  stepS: number;
  /** Tracks to write. */
  tracks: readonly CzmlTrack[];
  /** Point size in pixels; defaults to four, matching the close view. */
  pixelSize?: number;
}

/** A CZML packet, as plain JSON. */
export type CzmlPacket = Record<string, unknown>;

/**
 * Build a CZML document.
 *
 * The document packet carries the clock, so a consumer can play the animation without knowing
 * the export's parameters. Each satellite packet carries its own `epoch`, which keeps a packet
 * meaningful when it is separated from the document.
 * @param options the export parameters
 * @returns packets, document first
 */
export function buildCzml(options: CzmlOptions): CzmlPacket[] {
  if (options.spanS <= 0) {
    throw new Error('Span must be positive');
  }
  if (options.stepS <= 0) {
    throw new Error('Step must be positive');
  }
  const pixelSize = options.pixelSize ?? 4;
  const document: CzmlPacket = {
    id: 'document',
    name: 'Constellation',
    version: '1.0',
    clock: {
      interval: `${options.epochIso}/${addSecondsIso(options.epochIso, options.spanS)}`,
      currentTime: options.epochIso,
      multiplier: 60,
      range: 'LOOP_STOP',
      step: 'SYSTEM_CLOCK_MULTIPLIER',
    },
  };

  const packets = options.tracks.map((track) => {
    const positions: number[] = [];
    for (const sample of track.samples) {
      positions.push(sample.offsetS, sample.lonDeg, sample.latDeg, sample.altitudeM);
    }
    return {
      id: track.id,
      availability: `${options.epochIso}/${addSecondsIso(options.epochIso, options.spanS)}`,
      position: { epoch: options.epochIso, cartographicDegrees: positions },
      point: { pixelSize, color: { rgba: [43, 108, 176, 255] } },
    };
  });

  return [document, ...packets];
}

/**
 * Add seconds to an ISO 8601 instant.
 * @param iso the instant
 * @param seconds seconds to add
 * @returns the resulting ISO 8601 string
 */
export function addSecondsIso(iso: string, seconds: number): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) {
    throw new Error(`Not an ISO 8601 instant: ${iso}`);
  }
  return new Date(at + seconds * 1_000).toISOString();
}
