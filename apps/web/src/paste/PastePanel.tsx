import { useState } from 'react';
import type { Target } from '@cp/schema';
import { useProject } from '../state/provider';
import { parsePaste, parsePoint, type ParsedPoint } from './parse';
import './paste.css';

/**
 * Paste panel, PRD section 9.2: coordinates, map links, Plus Codes, MGRS and UTM
 * from one paste box, with a preview before anything is added.
 *
 * Short links are expanded by the relay first, because only the relay may make
 * outbound requests (PRD section 13.3).
 */

/** Short-link pattern, used only to decide whether the relay is needed. */
const SHORT_LINK = /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps)\/\S+/i;

const label = (source: ParsedPoint['source']): string => {
  switch (source) {
    case 'coordinates':
      return 'coordinates';
    case 'dms':
      return 'degrees and minutes';
    case 'plusCode':
      return 'Plus Code';
    case 'mgrs':
      return 'MGRS';
    case 'utm':
      return 'UTM';
    default:
      return `${source} link`;
  }
};

/**
 * The paste box and its preview.
 * @returns the paste panel
 */
export function PastePanel() {
  const update = useProject((state) => state.update);
  const [text, setText] = useState('');
  const [points, setPoints] = useState<ParsedPoint[]>([]);
  const [problem, setProblem] = useState<string>();

  const expand = async (link: string): Promise<string | undefined> => {
    const response = await fetch(`/api/expand?url=${encodeURIComponent(link)}`);
    if (!response.ok) {
      const body = (await response.json()) as { problem?: string };
      setProblem(
        body.problem === 'private-address'
          ? 'That link points at a private address and was refused.'
          : body.problem === 'too-many-redirects'
            ? 'That link redirects more than three times and was refused.'
            : body.problem === 'timeout'
              ? 'That link took too long to answer.'
              : 'That short link could not be expanded.',
      );
      return undefined;
    }
    const body = (await response.json()) as { url: string };
    return body.url;
  };

  const review = async (): Promise<void> => {
    setProblem(undefined);
    let working = text;
    const link = SHORT_LINK.exec(text)?.[0];
    if (link !== undefined) {
      const expanded = await expand(link);
      if (expanded === undefined) {
        setPoints([]);
        return;
      }
      working = text.replace(link, expanded);
    }
    const found = parsePaste(working);
    setPoints(found);
    if (found.length === 0) {
      setProblem('No coordinates, map link, Plus Code, MGRS or UTM reference was found.');
    }
  };

  const add = (): void => {
    const targets: Target[] = points.map((point, index) => ({
      id: `p-${Date.now().toString(36)}-${index}`,
      name: `Pasted ${index + 1}`,
      kind: 'point',
      position: point.lonLat,
      priority: 'must',
    }));
    update((draft) => {
      draft.inputs.targets.push(...targets);
    });
    setPoints([]);
    setText('');
  };

  return (
    <section className="paste" aria-labelledby="paste-heading" data-testid="paste-panel">
      <h3 className="paste__heading" id="paste-heading">
        Paste a location
      </h3>
      <label className="paste__label" htmlFor="paste-input">
        One value per line
        <textarea
          id="paste-input"
          className="paste__input"
          rows={3}
          data-testid="paste-input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => {
            void review();
          }}
        />
      </label>

      {problem === undefined ? null : (
        <p className="paste__problem" role="alert" data-testid="paste-error">
          {problem}
        </p>
      )}

      {points.length === 0 ? null : (
        <div className="paste__preview" data-testid="paste-preview">
          <ul className="paste__list">
            {points.map((point, index) => (
              <li key={`${point.text}-${index}`}>
                {point.lonLat[1].toFixed(4)}, {point.lonLat[0].toFixed(4)}
                <span className="paste__source">{label(point.source)}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="paste__add" data-testid="paste-add" onClick={add}>
            Add {points.length} to the project
          </button>
        </div>
      )}
    </section>
  );
}

/** Re-exported so tests can check the classifier without rendering. */
export { parsePoint };
