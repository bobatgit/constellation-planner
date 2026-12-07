import { useCallback, useEffect, useRef, useState } from 'react';
import { detectWebgl2, type Webgl2Support } from './capabilities';
import { GlobeLoadError } from './loader';
import './globe.css';

/**
 * The globe pane, PRD sections 9.1 and 13.4, work packages W6.1, W6.3 and W6.6.
 *
 * The globe is opened on demand: the button appears beside the map, WebGL2 is checked before
 * anything is imported, and a browser without it gets the message rather than a blank canvas.
 * The viewer module is imported only when it is actually needed, which is what keeps the
 * initial bundle inside its budget.
 */

/** State of the pane. */
type PaneState =
  | { kind: 'closed' }
  | { kind: 'unsupported'; detail: string }
  | { kind: 'loading' }
  | { kind: 'open' }
  | { kind: 'failed'; detail: string };

/**
 * The globe pane.
 * @returns the toggle and, when open, the globe container
 */
export function GlobePane() {
  const [state, setState] = useState<PaneState>({ kind: 'closed' });
  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<{ destroy: () => void } | undefined>(undefined);

  // The probe runs when the user opens the pane rather than at load, because a browser
  // without WebGL2 must still get a working 2D map and no downloaded globe chunk.
  const open = useCallback((): void => {
    setState({ kind: 'loading' });
  }, []);

  useEffect(() => {
    if (state.kind !== 'loading') {
      return;
    }
    const support: Webgl2Support = detectWebgl2(() =>
      typeof document === 'undefined' ? undefined : document.createElement('canvas'),
    );
    if (!support.supported) {
      setState({ kind: 'unsupported', detail: support.detail });
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const { createGlobe } = await import('./view');
        if (cancelled || containerRef.current === null) {
          return;
        }
        const handle = await createGlobe(containerRef.current);
        handleRef.current = handle;
        setState({ kind: 'open' });
      } catch (error) {
        if (cancelled) {
          return;
        }
        const detail =
          error instanceof GlobeLoadError ? error.message : error instanceof Error ? error.message : String(error);
        setState({ kind: 'failed', detail });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [state.kind]);

  // A viewer left running after the pane closes keeps a WebGL context and a render loop.
  useEffect(
    () => () => {
      handleRef.current?.destroy();
      handleRef.current = undefined;
    },
    [],
  );

  return (
    <div className="globe" data-testid="globe-pane">
      <button
        type="button"
        className="globe__toggle"
        data-testid="globe-toggle"
        onClick={() => {
          if (state.kind === 'closed') {
            open();
            return;
          }
          handleRef.current?.destroy();
          handleRef.current = undefined;
          setState({ kind: 'closed' });
        }}
      >
        {state.kind === 'closed' ? 'Open globe' : 'Close globe'}
      </button>

      {state.kind === 'unsupported' ? (
        <p className="globe__message" role="status" data-testid="globe-fallback">
          {state.detail}
        </p>
      ) : null}

      {state.kind === 'failed' ? (
        <p className="globe__message globe__message--error" role="alert" data-testid="globe-error">
          {state.detail}
        </p>
      ) : null}

      {state.kind === 'loading' ? (
        <p className="globe__message" role="status" data-testid="globe-loading">
          Loading the globe…
        </p>
      ) : null}

      <div
        className="globe__canvas"
        data-testid="globe-canvas"
        ref={containerRef}
        hidden={state.kind !== 'open'}
      />
    </div>
  );
}
