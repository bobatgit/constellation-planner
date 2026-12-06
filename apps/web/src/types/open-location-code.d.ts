/**
 * Minimal typings for open-location-code, which ships none.
 *
 * Only the two calls the app makes are declared, so a typo in another method
 * still fails the build rather than passing silently.
 */
declare module 'open-location-code' {
  export interface OpenLocationCodeArea {
    codeLength: number;
    latitudeLo: number;
    longitudeLo: number;
    latitudeHi: number;
    longitudeHi: number;
  }

  export class OpenLocationCode {
    encode(latitude: number, longitude: number, codeLength?: number): string;
    decode(code: string): OpenLocationCodeArea;
    isValid(code: string): boolean;
  }
}
