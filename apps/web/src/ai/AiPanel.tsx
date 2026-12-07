import { useState } from 'react';
import { checkAvailability } from './availability';
import './ai.css';

/**
 * The assistant panel, PRD sections 8.1 and 9.1, gate P7-8.
 *
 * The panel says plainly whether the assistant can be used and why not. It never hides the absence:
 * a disabled control with a reason is honest, and a control that looks ready and fails on use is not.
 */

/** What the panel is configured with. */
export interface AiPanelProps {
  /** Provider id, when the build has one configured. */
  providerId?: string;
  /** Whether a key is held for it. */
  hasKey?: boolean;
  /** Whether the browser believes it is online. */
  online?: boolean;
  /** Called when the user supplies a key. */
  onKey?: (key: string) => void;
}

/**
 * The assistant panel.
 * @param props configuration and the key callback
 * @returns the panel
 */
export function AiPanel({ providerId, hasKey = false, online = true, onKey }: AiPanelProps) {
  const [draft, setDraft] = useState('');
  const availability = checkAvailability({
    ...(providerId === undefined ? {} : { providerId }),
    hasKey,
    online,
  });

  return (
    <section className="ai" aria-labelledby="ai-heading" data-testid="ai-panel">
      <h3 className="ai__title" id="ai-heading">
        Assistant
      </h3>
      <p
        className={`ai__status ai__status--${availability.available ? 'ready' : 'off'}`}
        role="status"
        data-testid="ai-status"
      >
        {availability.message}
      </p>

      {availability.reason === 'no-key' || availability.available ? (
        <form
          className="ai__key"
          onSubmit={(event) => {
            event.preventDefault();
            onKey?.(draft);
            setDraft('');
          }}
        >
          <label className="ai__label" htmlFor="ai-key">
            Your API key
          </label>
          <input
            id="ai-key"
            className="ai__input"
            type="password"
            autoComplete="off"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            data-testid="ai-key"
          />
          <button className="ai__button" type="submit" data-testid="ai-key-submit">
            Use this key
          </button>
          <p className="ai__hint">The key stays in this browser session unless you choose to remember it.</p>
        </form>
      ) : null}
    </section>
  );
}
