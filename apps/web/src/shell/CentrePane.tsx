/**
 * Centre area: the 2D map and 3D globe arrive in Phases 1 and 6. The time
 * scrubber is present but inert so the layout is settled now.
 */
export function CentrePane() {
  return (
    <main className="panel panel--centre" aria-label="Map" data-testid="centre">
      <div className="map-placeholder">
        <p className="map-placeholder__title">No targets yet</p>
        <p className="map-placeholder__hint">
          The map arrives in Phase 1. Add a target to start a design.
        </p>
      </div>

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
