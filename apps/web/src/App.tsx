import { Specimen } from './fonts/Specimen';
import { Shell } from './shell/Shell';
import { StoreBootstrap } from './state/StoreBootstrap';
import './fonts/specimen.css';

/**
 * Application root. The font specimen page is reached with `?specimen=1` so
 * gate P1-14 needs no map data and no separate build.
 * @returns the page for the current URL
 */
export function App() {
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
