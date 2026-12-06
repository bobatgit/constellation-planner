import { useEffect, useRef, useState } from 'react';
import { useProject } from '../state/provider';
import './search.css';

/**
 * Place type-ahead, PRD section 9.2.
 *
 * The query goes to the relay and is never stored or logged (PRD section 10.4).
 * Choosing a result adds a point target at that place.
 */

/** One search hit as the route returns it. */
interface Place {
  name: string;
  country: string;
  lat: number;
  lon: number;
}

/** Delay before a keystroke reaches the relay, matching the solver debounce. */
const DEBOUNCE_MS = 150;

/**
 * The search box and its result list.
 * @returns the place search
 */
export function PlaceSearch() {
  const addTarget = useProject((state) => state.addTarget);
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<Place[]>([]);
  const [problem, setProblem] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (timer.current !== undefined) {
      clearTimeout(timer.current);
    }
    const trimmed = query.trim();
    if (trimmed === '') {
      setPlaces([]);
      setProblem(undefined);
      return;
    }
    timer.current = setTimeout(() => {
      const url = `/api/places?q=${encodeURIComponent(trimmed)}&limit=8`;
      fetch(url)
        .then(async (response) => {
          if (!response.ok) {
            const body = (await response.json()) as { detail?: string; error?: string };
            setProblem(body.detail ?? body.error ?? `search failed with ${response.status}`);
            setPlaces([]);
            return;
          }
          const body = (await response.json()) as { places: Place[] };
          setProblem(undefined);
          setPlaces(body.places);
        })
        .catch((error: unknown) => {
          setProblem(`search failed: ${error instanceof Error ? error.message : 'network error'}`);
        });
    }, DEBOUNCE_MS);

    return () => {
      if (timer.current !== undefined) {
        clearTimeout(timer.current);
      }
    };
  }, [query]);

  return (
    <section className="search" aria-labelledby="search-heading" data-testid="place-search">
      <h3 className="search__heading" id="search-heading">
        Find a place
      </h3>
      <input
        className="search__input"
        type="search"
        aria-label="Search places by name"
        placeholder="City or place name"
        data-testid="place-input"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {problem === undefined ? null : (
        <p className="search__problem" role="alert">
          {problem}
        </p>
      )}
      {places.length === 0 ? null : (
        <ul className="search__results" data-testid="place-results">
          {places.map((place) => (
            <li key={`${place.name}-${place.lat}-${place.lon}`}>
              <button
                type="button"
                className="search__result"
                onClick={() => {
                  addTarget({
                    id: `s-${Date.now().toString(36)}`,
                    name: place.name,
                    kind: 'point',
                    position: [place.lon, place.lat],
                    priority: 'must',
                  });
                  setQuery('');
                  setPlaces([]);
                }}
              >
                {place.name}
                <span className="search__country">{place.country}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
