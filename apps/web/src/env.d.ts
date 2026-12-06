/** Typed environment for the web app. */
interface ImportMetaEnv {
  /** Path or URL of the PMTiles map file, for example `/maps/zurich.pmtiles`. */
  readonly VITE_MAP_PMTILES_URL?: string;
  readonly DEV: boolean;
  readonly PROD: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
