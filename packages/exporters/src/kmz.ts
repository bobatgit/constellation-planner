/**
 * KML for the static KMZ, PRD sections 12 and 12.2, work package W8.5, decision D54.
 *
 * A static KMZ is a picture of the design, not a timeline: no time elements at all, because a file with
 * a TimeStamp that Google Earth cannot interpolate silently shows nothing. Coarsening follows D54's
 * order so the file stays under the import limit while the shapes a reader actually looks at are the
 * last to be simplified.
 */

/** One ring of coordinates, longitude and latitude in degrees. */
export type Ring = ReadonlyArray<readonly [number, number]>;

/** A polygon to draw. */
export interface KmlPolygon {
  /** Name shown in the places panel. */
  name: string;
  /** Outer ring. */
  ring: Ring;
  /** Fill colour, as eight hex digits in KML's aabbggrr order. */
  fillColour?: string;
}

/** A line to draw. */
export interface KmlLine {
  /** Name. */
  name: string;
  /** Coordinates. */
  path: Ring;
  /** Line colour. */
  lineColour?: string;
}

/** What the document contains. */
export interface KmlInput {
  /** Document name. */
  name: string;
  /** Description shown when the file opens. */
  description?: string;
  /** Polygons. */
  polygons?: readonly KmlPolygon[];
  /** Lines. */
  lines?: readonly KmlLine[];
}

/**
 * Escape text for XML.
 * @param value the text
 * @returns escaped text
 */
export function escapeKml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Format a ring as KML coordinates, closing it. */
function coordinatesOf(ring: Ring): string {
  const points = [...ring];
  const first = points[0];
  const last = points[points.length - 1];
  if (first !== undefined && last !== undefined && (first[0] !== last[0] || first[1] !== last[1])) {
    points.push(first);
  }
  return points.map(([lon, lat]) => `${lon.toFixed(6)},${lat.toFixed(6)},0`).join(' ');
}

/**
 * Thin a ring while keeping its shape recognisable.
 *
 * Every `stride`-th vertex is kept and the first is repeated at the end, which is what makes a thinned
 * ring still close. A stride of one returns the ring unchanged.
 * @param ring the ring
 * @param stride keep every stride-th vertex
 * @returns the thinned ring
 */
export function coarsenRing(ring: Ring, stride: number): Ring {
  if (stride <= 1 || ring.length <= 3) {
    return ring;
  }
  const kept: Array<[number, number]> = [];
  for (let index = 0; index < ring.length; index += stride) {
    kept.push([ring[index]![0], ring[index]![1]]);
  }
  const first = ring[0]!;
  const lastKept = kept[kept.length - 1]!;
  if (lastKept[0] !== first[0] || lastKept[1] !== first[1]) {
    kept.push([first[0], first[1]]);
  }
  return kept;
}

/**
 * Count the vertices a document draws.
 * @param input the document
 * @returns the total
 */
export function vertexCount(input: KmlInput): number {
  const polygons = (input.polygons ?? []).reduce((sum, polygon) => sum + polygon.ring.length, 0);
  const lines = (input.lines ?? []).reduce((sum, line) => sum + line.path.length, 0);
  return polygons + lines;
}

/**
 * Coarsen a document in D54's order until it fits a vertex budget.
 *
 * Footprint vertices go first, because a footprint is a coarse shape already; footprints outside the
 * service region go next, because they matter least; ground tracks last, because they are the thing a
 * reader follows.
 * @param input the document
 * @param budget most vertices allowed
 * @returns the document, thinned as far as it needed to be
 */
export function coarsenToBudget(input: KmlInput, budget: number): { input: KmlInput; coarsened: boolean } {
  if (vertexCount(input) <= budget) {
    return { input, coarsened: false };
  }
  let polygons = [...(input.polygons ?? [])];
  let lines = [...(input.lines ?? [])];
  let stride = 1;
  while (vertexCount({ ...input, polygons, lines }) > budget && stride < 64) {
    stride *= 2;
    polygons = polygons.map((polygon) => ({ ...polygon, ring: coarsenRing(polygon.ring, stride) }));
    if (vertexCount({ ...input, polygons, lines }) > budget) {
      lines = lines.map((line) => ({ ...line, path: coarsenRing(line.path, stride) }));
    }
  }
  return { input: { ...input, polygons, lines }, coarsened: stride > 1 };
}

/**
 * Write the KML text.
 *
 * There is no time element anywhere in the output, which is what makes the file static; a test asserts
 * the absence rather than trusting the builder to remember.
 * @param input the document
 * @returns the KML
 */
export function writeKml(input: KmlInput): string {
  const polygons = (input.polygons ?? [])
    .map(
      (polygon) => `    <Placemark>
      <name>${escapeKml(polygon.name)}</name>
      <styleUrl>#polygon</styleUrl>
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>${coordinatesOf(polygon.ring)}</coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
    </Placemark>`,
    )
    .join('\n');

  const lines = (input.lines ?? [])
    .map(
      (line) => `    <Placemark>
      <name>${escapeKml(line.name)}</name>
      <styleUrl>#line</styleUrl>
      <LineString>
        <coordinates>${coordinatesOf(line.path)}</coordinates>
      </LineString>
    </Placemark>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeKml(input.name)}</name>
    ${input.description === undefined ? '' : `<description>${escapeKml(input.description)}</description>`}
    <Style id="polygon">
      <PolyStyle>
        <fill>1</fill>
        <outline>1</outline>
      </PolyStyle>
    </Style>
    <Style id="line">
      <LineStyle>
        <width>1.5</width>
      </LineStyle>
    </Style>
${polygons}
${lines}
  </Document>
</kml>
`;
}

/**
 * Count the features a document draws.
 *
 * PRD 12.2 budgets features, not vertices: a reader's importer cares how many placemarks it must build, and
 * thinning vertices inside one placemark does not reduce that count.
 * @param input the document
 * @returns the number of placemarks
 */
export function featureCount(input: KmlInput): number {
  return (input.polygons ?? []).length + (input.lines ?? []).length;
}

/**
 * Drop features until the count fits a budget.
 *
 * Lines go first, then polygons, and the drop is reported rather than silent: a file that lost half its
 * placemarks and does not say so looks complete.
 * @param input the document
 * @param budget most placemarks allowed
 * @returns the document, how many were dropped, and which kind
 */
export function fitFeatures(
  input: KmlInput,
  budget: number,
): { input: KmlInput; dropped: number; droppedKind: 'none' | 'lines' | 'polygons' } {
  if (featureCount(input) <= budget) {
    return { input, dropped: 0, droppedKind: 'none' };
  }
  let lines = [...(input.lines ?? [])];
  let polygons = [...(input.polygons ?? [])];
  let dropped = 0;

  while (lines.length > 0 && polygons.length + lines.length > budget) {
    lines = lines.slice(0, -1);
    dropped += 1;
  }
  while (polygons.length > 0 && polygons.length + lines.length > budget) {
    polygons = polygons.slice(0, -1);
    dropped += 1;
  }
  return {
    input: { ...input, lines, polygons },
    dropped,
    droppedKind: dropped === 0 ? 'none' : lines.length < (input.lines ?? []).length ? 'lines' : 'polygons',
  };
}
