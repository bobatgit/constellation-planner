import { FIELDS } from './inputs/fields';
import { Specimen } from './fonts/Specimen';
import { Shell } from './shell/Shell';
import { StoreBootstrap } from './state/StoreBootstrap';
import './fonts/specimen.css';

/**
 * Application root. The font specimen page is reached with `?specimen=1` so
 * gate P1-14 needs no map data and no separate build.
 * @returns the page for the current URL
 */
/** Test hook: the field catalogue the UI must render. */
declare global {
  interface Window {
    __cpFields?: readonly string[];
  }
}

/**
 * Application root.
 * @returns the page for the current URL
 */
export function App() {
  window.__cpFields = FIELDS.map((field) => field.id);
  const params = new URLSearchParams(globalThis.location.search);
  if (params.has('specimen')) {
    return <Specimen />;
  }
  return (
    <StoreBootstrap>
      <Shell />
    </StoreBootstrap>
  );
}
