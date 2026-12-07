import { useEffect } from 'react';
import { useStore } from 'zustand';
import { useProject } from '../state/provider';
import { clockStore } from './clockStore';
import './time.css';

/**
 * The time scrubber, PRD sections 4.5 and 9.1, work package W6.2.
 *
 * One control for both views. It shows the instant it points at, because a scrubber whose
 * position nobody can read is a slider, not a time control.
 */

/** Format an instant for the reader, in UTC. */
function formatInstant(unixSeconds: number): string {
  return `${new Date(unixSeconds * 1_000).toISOString().replace('T', ' ').slice(0, 16)} UTC`;
}

/**
 * The scrubber.
 * @returns the control
 */
export function Scrubber() {
  const offsetS = useStore(clockStore, (state) => state.offsetS);
  const spanS = useStore(clockStore, (state) => state.spanS);
  const instant = useStore(clockStore, (state) => state.instantUnixSeconds());
  const setOffsetS = useStore(clockStore, (state) => state.setOffsetS);
  const coverageMode = useProject((state) => state.project.inputs.coverage?.mode ?? 'continuous');

  // The span follows the design, PRD 4.5: a revisit requirement may need three days, a
  // continuous one a single day. The clock is told, rather than guessing from the input.
  useEffect(() => {
    clockStore.getState().setMode(coverageMode === 'windows' ? 'windows' : 'continuous');
  }, [coverageMode]);

  return (
    <div className="scrubber" data-testid="scrubber">
      <label className="scrubber__label" htmlFor="scrubber-range">
        Time
      </label>
      <input
        id="scrubber-range"
        className="scrubber__range"
        type="range"
        min={0}
        max={spanS}
        step={60}
        value={offsetS}
        onChange={(event) => setOffsetS(Number(event.target.value))}
      />
      <output className="scrubber__instant" data-testid="scrubber-instant">
        {formatInstant(instant)}
      </output>
      <span className="scrubber__span" data-testid="scrubber-span">
        {Math.round(spanS / 3_600)} h
      </span>
    </div>
  );
}
