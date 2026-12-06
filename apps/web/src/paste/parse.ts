import { bandForLatitude, latLonToUtm, utmToLatLon } from '@cp/engine';
import { toPoint as mgrsToPoint } from 'mgrs';
import { OpenLocationCode } from 'open-location-code';
import type { LonLat } from '@cp/engine';

/**
 * Paste parsing, PRD section 9.2: coordinates, map links, Plus Codes, MGRS and
 * UTM, from the five services a user is likely to copy from.
 *
 * MGRS and Plus Codes delegate to their reference implementations (D61); UTM is
 * the in-house grid in the engine, and ASCII folding comes from the same maths.
 */

const olc = new OpenLocationCode();

/** Where a point came from, shown in the paste preview. */
export type PointSource = 'coordinates' | 'dms' | 'google' | 'apple' | 'osm' | 'bing' | 'plusCode' | 'mgrs' | 'utm';

/** One parsed point. */
export interface ParsedPoint {
  lonLat: LonLat;
  source: PointSource;
  /** The text that produced it, trimmed for display. */
  text: string;
}

const round = (value: number): number => Math.round(value * 1e6) / 1e6;

const validLonLat = (lon: number, lat: number): boolean =>
  Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon) <= 180 && Math.abs(lat) <= 90;

/** Two decimal numbers, latitude first, which is how people copy coordinates. */
const DECIMAL = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** Degrees, minutes, seconds with a hemisphere, in either order. */
const DMS_PART = /(-?\d{1,3})\s*°\s*(\d{1,2})?\s*['′]?\s*(\d{1,2}(?:\.\d+)?)?\s*["″]?\s*([NSEW])/gi;

/**
 * Read a degrees-minutes-seconds string.
 * @param text candidate text
 * @returns a point when two hemispheres are present
 */
function parseDms(text: string): ParsedPoint | undefined {
  const parts = [...text.matchAll(DMS_PART)];
  if (parts.length < 2) {
    return undefined;
  }
  let lat: number | undefined;
  let lon: number | undefined;
  for (const part of parts) {
    const degrees = Number(part[1] ?? '0');
    const minutes = Number(part[2] ?? '0');
    const seconds = Number(part[3] ?? '0');
    const hemisphere = (part[4] ?? '').toUpperCase();
    const magnitude = Math.abs(degrees) + minutes / 60 + seconds / 3600;
    const signed = hemisphere === 'S' || hemisphere === 'W' ? -magnitude : magnitude;
    if (hemisphere === 'N' || hemisphere === 'S') {
      lat = signed;
    } else {
      lon = signed;
    }
  }
  if (lat === undefined || lon === undefined || !validLonLat(lon, lat)) {
    return undefined;
  }
  return { lonLat: [round(lon), round(lat)], source: 'dms', text: text.trim() };
}

/**
 * Read a coordinate pair.
 * @param text candidate text
 * @returns a point when the text is exactly two numbers
 */
function parseCoordinates(text: string): ParsedPoint | undefined {
  const match = DECIMAL.exec(text);
  if (match === null) {
    return undefined;
  }
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  if (!validLonLat(lon, lat)) {
    return undefined;
  }
  return { lonLat: [round(lon), round(lat)], source: 'coordinates', text: text.trim() };
}

/** Read one URL and its query or fragment. */
interface UrlPoint {
  host: string;
  path: string;
  params: URLSearchParams;
  hash: string;
}

/**
 * Parse a URL without throwing on malformed input.
 * @param text candidate text
 * @returns the parts, or undefined when it is not a URL
 */
function readUrl(text: string): UrlPoint | undefined {
  try {
    const url = new URL(text.trim());
    return {
      host: url.hostname.toLowerCase(),
      path: url.pathname,
      params: url.searchParams,
      hash: url.hash,
    };
  } catch {
    return undefined;
  }
}

/**
 * Read a map link from any of the five services.
 * @param text candidate text
 * @returns a point when the link carries coordinates
 */
function parseMapLink(text: string): ParsedPoint | undefined {
  const url = readUrl(text);
  if (url === undefined) {
    return undefined;
  }
  const done = (lon: number, lat: number, source: PointSource): ParsedPoint | undefined =>
    validLonLat(lon, lat) ? { lonLat: [round(lon), round(lat)], source, text: text.trim() } : undefined;

  if (url.host.endsWith('google.com') || url.host === 'maps.google.com' || url.host.endsWith('goo.gl')) {
    const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url.path);
    if (at !== null) {
      return done(Number(at[2]), Number(at[1]), 'google');
    }
    const place = /[!]3d(-?\d+(?:\.\d+)?)[!]4d(-?\d+(?:\.\d+)?)/.exec(decodeURIComponent(`${url.path}${url.hash}`));
    if (place !== null) {
      return done(Number(place[2]), Number(place[1]), 'google');
    }
    const query = url.params.get('q') ?? url.params.get('ll');
    if (query !== null) {
      const parts = query.split(',').map(Number);
      if (parts.length >= 2) {
        return done(parts[1] as number, parts[0] as number, 'google');
      }
    }
    return undefined;
  }

  if (url.host === 'maps.apple.com') {
    const ll = url.params.get('ll');
    if (ll !== null) {
      const [lat, lon] = ll.split(',').map(Number);
      return done(lon as number, lat as number, 'apple');
    }
    return undefined;
  }

  if (url.host.endsWith('openstreetmap.org')) {
    const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
    const markerLat = url.params.get('mlat') ?? fragment.get('mlat');
    const markerLon = url.params.get('mlon') ?? fragment.get('mlon');
    if (markerLat !== null && markerLon !== null) {
      return done(Number(markerLon), Number(markerLat), 'osm');
    }
    const map = /map=\d+(?:\.\d+)?\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/.exec(url.hash);
    if (map !== null) {
      return done(Number(map[2]), Number(map[1]), 'osm');
    }
    return undefined;
  }

  if (url.host.endsWith('bing.com')) {
    const cp = url.params.get('cp');
    if (cp !== null) {
      const [lat, lon] = cp.split('~').map(Number);
      return done(lon as number, lat as number, 'bing');
    }
    return undefined;
  }

  return undefined;
}

const PLUS_CODE = /\b[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{0,3}\b/i;
const MGRS = /\b(\d{1,2})([C-HJ-NP-X])([A-HJ-NP-Z])([A-HJ-NP-V])\s?(\d{2})?\s?(\d{2})?\s?(\d{2})?\s?(\d{2})?\s?(\d{2})?\b/i;
const UTM = /\b(\d{1,2})([C-HJ-NP-X])(\d{9,14})\b/i;

/**
 * Parse one piece of pasted text.
 * @param text one line or one value
 * @returns the point, or undefined when the text carries none
 */
export function parsePoint(text: string): ParsedPoint | undefined {
  const trimmed = text.trim();
  if (trimmed === '') {
    return undefined;
  }

  const link = parseMapLink(trimmed);
  if (link !== undefined) {
    return link;
  }

  const coordinates = parseCoordinates(trimmed);
  if (coordinates !== undefined) {
    return coordinates;
  }

  const dms = parseDms(trimmed);
  if (dms !== undefined) {
    return dms;
  }

  const plusMatch = PLUS_CODE.exec(trimmed);
  if (plusMatch !== null) {
    try {
      const area = olc.decode(plusMatch[0].toUpperCase());
      return {
        lonLat: [round((area.longitudeLo + area.longitudeHi) / 2), round((area.latitudeLo + area.latitudeHi) / 2)],
        source: 'plusCode',
        text: trimmed,
      };
    } catch {
      return undefined;
    }
  }

  const mgrsMatch = MGRS.exec(trimmed.replace(/\s+/g, ''));
  if (mgrsMatch !== null) {
    try {
      // The library returns a bare [lon, lat] pair although its typings say
      // otherwise, so both shapes are accepted here.
      const result = mgrsToPoint(mgrsMatch[0].toUpperCase()) as unknown as
        | [number, number]
        | { coordinates: [number, number] };
      const coordinates = Array.isArray(result) ? result : result.coordinates;
      const [lon, lat] = coordinates;
      if (validLonLat(lon, lat)) {
        return { lonLat: [round(lon), round(lat)], source: 'mgrs', text: trimmed };
      }
    } catch {
      return undefined;
    }
  }

  const utmMatch = UTM.exec(trimmed.replace(/\s+/g, ''));
  if (utmMatch !== null) {
    const band = (utmMatch[2] as string).toUpperCase();
    const digits = utmMatch[3] as string;
    const [lat, lon] = utmToLatLon({
      zone: Number(utmMatch[1]),
      south: band < 'N',
      // Easting is always six digits; the northing takes the rest.
      easting: Number(digits.slice(0, 6)),
      northing: Number(digits.slice(6)),
    });
    if (validLonLat(lon, lat)) {
      return { lonLat: [round(lon), round(lat)], source: 'utm', text: trimmed };
    }
  }

  return undefined;
}

/**
 * Parse pasted text with one value per line.
 * @param text multi-line paste
 * @returns every point found, in order
 */
export function parsePaste(text: string): ParsedPoint[] {
  return text
    .split(/\r?\n|;/)
    .map((line) => parsePoint(line))
    .filter((point): point is ParsedPoint => point !== undefined);
}

/**
 * Format a point as UTM, for the preview and for tests.
 * @param lonLat the point
 * @returns a UTM string with zone, band and metre values
 */
export function toUtmText(lonLat: LonLat): string {
  const utm = latLonToUtm(lonLat[1], lonLat[0]);
  const band = bandForLatitude(lonLat[1]) ?? (utm.south ? 'M' : 'N');
  return `${utm.zone}${band} ${Math.round(utm.easting)} ${Math.round(utm.northing)}`;
}
