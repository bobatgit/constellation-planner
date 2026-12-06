import { MapView } from '../map/MapView';

/**
 * Centre area: the 2D map, plus the inert time scrubber that Phase 6 fills in.
 * @returns the centre region
 */
export function CentrePane() {
  return (
    <main className="panel panel--centre" aria-label="Map" data-testid="centre">
      <MapView />

      <div className="scrubber">
        <label className="scrubber__label" htmlFor="scrubber-time">
          Time
        </label>
        <input
          id="scrubber-time"
          className="scrubber__input"
          type="range"
          min={0}
          max={1440}
          defaultValue={0}
          disabled
          aria-describedby="scrubber-hint"
        />
        <span id="scrubber-hint" className="scrubber__hint">
          24 h span, available once a design exists
        </span>
      </div>
    </main>
  );
}
