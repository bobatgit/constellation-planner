import { AttributionControl, Map, NavigationControl, addProtocol, setWorkerUrl } from 'maplibre-gl';
import { PMTiles, Protocol } from 'pmtiles';
import { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  ATTRIBUTION,
  FALLBACK_SOURCE_MAX_ZOOM,
  MAP_CENTRE,
  MAP_ZOOM,
  VIEW_MAX_ZOOM,
  assertMapAsset,
  resolveMapUrl,
} from './config';
import { buildMapStyle } from './style';
import './map.css';

let protocolRegistered = false;

/**
 * The archive states its own deepest zoom. Reading it here keeps the style honest when the file is replaced by a fuller
 * cut, which is the plan for the zoom 0-12 build, and avoids a constant that silently stops matching the data.
 * @param url absolute PMTiles URL
 * @returns the archive's maximum zoom, or the fallback when the header cannot be read
 */
async function readSourceMaxZoom(url: string): Promise<number> {
  try {
    const header = await new PMTiles(url).getHeader();
    return header.maxZoom;
  } catch {
    return FALLBACK_SOURCE_MAX_ZOOM;
  }
}

/** MapLibre needs the pmtiles protocol registered once per page. */
function registerProtocol(): void {
  if (protocolRegistered) {
    return;
  }
  const protocol = new Protocol();
  addProtocol('pmtiles', protocol.tile);
  protocolRegistered = true;
}

/** Test hook so Playwright can drive zooms without private APIs. */
declare global {
  interface Window {
    __cpMap?: Map;
  }
}

/** Props for the map view. */
export interface MapViewProps {
  /** Called once the map exists, so drawing tools can attach. */
  onReady?: (map: Map) => void;
}

/**
 * The 2D map: local tiles, local glyphs, attribution at every zoom.
 * @returns the map region
 */
export function MapView({ onReady }: MapViewProps = {}) {
  const container = useRef<HTMLDivElement>(null);
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    const element = container.current;
    if (element === null) {
      return;
    }
    let map: Map | undefined;
    let cancelled = false;

    const start = async (): Promise<void> => {
      const url = resolveMapUrl();
      try {
        await assertMapAsset(url);
      } catch (error) {
        if (!cancelled) {
          setFailure(error instanceof Error ? error.message : String(error));
        }
        return;
      }
      if (cancelled) {
        return;
      }
      const sourceMaxZoom = await readSourceMaxZoom(url);
      if (cancelled) {
        return;
      }
      registerProtocol();
      // Vite cannot resolve the worker bundled next to maplibre-gl, so it is
      // copied into the public folder before dev and build.
      setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      // MapLibre GL JS v6 needs WebGL2 and throws without it. A browser that cannot provide a
      // context must see why, rather than an unhandled rejection and an empty pane.
      let created: Map;
      try {
        created = new Map({
          container: element,
          style: buildMapStyle(url, sourceMaxZoom),
          center: MAP_CENTRE,
          zoom: MAP_ZOOM,
          maxZoom: VIEW_MAX_ZOOM,
          attributionControl: false,
        });
      } catch (error) {
        if (!cancelled) {
          setFailure(
            `This browser cannot create a WebGL2 context, which the map needs to draw. ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
        return;
      }
      map = created;
      created.addControl(new AttributionControl({ compact: false }), 'bottom-right');
      created.addControl(new NavigationControl({ showCompass: false }), 'top-right');
      created.getCanvas().setAttribute('aria-label', 'Coverage map');
      window.__cpMap = created;
      // Drawing tools add sources and layers, so they must wait for the style.
      created.once('load', () => {
        if (!cancelled) {
          onReady?.(created);
        }
      });
    };

    void start();

    return () => {
      cancelled = true;
      map?.remove();
      delete window.__cpMap;
    };
  }, [onReady]);

  return (
    <div className="map" data-testid="map">
      <div ref={container} className="map__canvas" />
      {failure === undefined ? null : (
        <div className="map__error" role="alert" data-testid="map-error">
          <p className="map__error-title">The map could not be drawn</p>
          <p className="map__error-detail">{failure}</p>
        </div>
      )}
      <p className="map__attribution" data-testid="map-attribution">
        {ATTRIBUTION}
      </p>
    </div>
  );
}
