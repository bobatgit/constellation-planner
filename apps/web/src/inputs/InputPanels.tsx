import { useState } from 'react';
import { FieldRow } from './FieldRow';
import { FIELDS, defaultFor } from './fields';
import { getPath, setPath } from './paths';
import { confirmField } from '../state/project';
import { useProject } from '../state/provider';
import './inputs.css';

/**
 * Input forms, one section per block of PRD section 2.
 *
 * Every numeric field comes from the shared catalogue, so the range and the
 * message match the table; the "Assumed" badge is read from `assumed`, which
 * makes it data rather than UI state.
 */

const ORBIT_CLASSES = [
  { value: 'auto', label: 'Auto' },
  { value: 'LEO', label: 'Low Earth orbit' },
  { value: 'MEO', label: 'Medium Earth orbit' },
  { value: 'GEO', label: 'Geostationary' },
];

const FAMILIES = [
  { value: 'walkerDelta', label: 'Walker Delta' },
  { value: 'walkerStar', label: 'Walker Star (polar)' },
  { value: 'equatorialRing', label: 'Equatorial ring' },
  { value: 'geoSlots', label: 'GEO slots' },
];

const LINK_TYPES = [
  { value: 'bentPipe', label: 'Bent-pipe' },
  { value: 'd2d', label: 'Direct to device' },
  { value: 'storeForward', label: 'Store and forward' },
];

const TERMINALS = [
  { value: 'handheld', label: 'Handheld' },
  { value: 'iotModule', label: 'IoT module' },
  { value: 'portableFlatPanel', label: 'Portable flat panel' },
  { value: 'fixedFlatPanel', label: 'Fixed flat panel' },
  { value: 'vsatDish', label: 'VSAT dish' },
];

const MOBILITY = [
  { value: 'fixed', label: 'Fixed' },
  { value: 'landMobile', label: 'Land mobile' },
  { value: 'maritime', label: 'Maritime' },
  { value: 'aeronautical', label: 'Aeronautical' },
];

const AUDIENCES = [
  { value: 'engineer', label: 'Engineer' },
  { value: 'business', label: 'Business' },
  { value: 'hobbyist', label: 'Hobbyist' },
];

/** Stable empty list, so the selector never returns a fresh array to zustand. */
const NO_SITES: ReadonlyArray<readonly [number, number]> = [];

const RANKING_LABELS: Record<string, string> = {
  mustTargets: 'Must-cover targets',
  coverageType: 'Coverage type',
  throughput: 'Throughput and users',
  terminalClass: 'Terminal class',
  orbitClass: 'Orbit class',
  frequency: 'Frequency and channel',
  shouldTargets: 'Should-cover targets',
};

/** Props for one field, resolved from the document. */
function useFieldCommit(): {
  commit: (id: string, value: number | string | undefined) => void;
  valueOf: (id: string) => number | string | undefined;
  assumed: (id: string) => boolean;
} {
  const inputs = useProject((state) => state.project.inputs);
  const assumedList = useProject((state) => state.project.assumed);
  const update = useProject((state) => state.update);

  return {
    commit: (id, value) =>
      update((draft) => {
        // Comms requires a downlink and a link type. PRD section 2.4 defaults
        // the link type to bent-pipe, so the first comms edit seeds it and the
        // document stays valid.
        if (id.startsWith('comms.') && draft.inputs.comms === undefined) {
          setPath(draft.inputs, 'comms', { linkType: 'bentPipe' });
          if (!draft.assumed.includes('comms.linkType')) {
            draft.assumed.push('comms.linkType');
          }
        }
        setPath(draft.inputs, id, value);
        draft.assumed = confirmField(draft.assumed, id);
      }),
    valueOf: (id) => {
      const stored = getPath(inputs, id);
      return stored === undefined || stored === null ? defaultFor(id) : (stored as number | string);
    },
    assumed: (id) => assumedList.includes(id),
  };
}

/** Field rows for one list of catalogue ids. */
function Rows({ ids }: { ids: readonly string[] }) {
  const { commit, valueOf, assumed } = useFieldCommit();
  return (
    <>
      {ids.map((id) => {
        const field = FIELDS.find((item) => item.id === id);
        if (field === undefined) {
          throw new Error(`Field ${id} is not in the catalogue`);
        }
        const options =
          id === 'orbit.class'
            ? ORBIT_CLASSES
            : id === 'comms.linkType'
              ? LINK_TYPES
              : id === 'terminal.class'
                ? TERMINALS
                : id === 'decision.audience'
                  ? AUDIENCES
                  : undefined;
        return (
          <FieldRow
            key={id}
            field={field}
            value={valueOf(id)}
            assumed={assumed(id)}
            onCommit={(value) => commit(id, value)}
            options={options}
          />
        );
      })}
    </>
  );
}

/** Raw select bound to a document path, for fields the catalogue does not range-check. */
function PathSelect({
  path,
  label,
  options,
}: {
  path: string;
  label: string;
  options: readonly { value: string; label: string }[];
}) {
  const value = useProject((state) => getPath(state.project.inputs, path));
  const update = useProject((state) => state.update);
  return (
    <div className="field">
      <label className="field__label" htmlFor={`path-${path}`}>
        {label}
      </label>
      <select
        id={`path-${path}`}
        className="field__input"
        data-testid={`field-${path}`}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) =>
          update((draft) => {
            setPath(draft.inputs, path, event.target.value === '' ? undefined : event.target.value);
          })
        }
      >
        <option value="">Not set</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * The six input sections.
 * @returns the input panels
 */
export function InputPanels() {
  const coverageMode = useProject((state) => state.project.inputs.coverage.mode);
  const comms = useProject((state) => state.project.inputs.comms);
  const commsPresent = comms !== undefined;
  const linkType = comms?.linkType;
  const ranking = useProject((state) => state.project.inputs.decision.ranking);
  const update = useProject((state) => state.update);
  const [siteLat, setSiteLat] = useState('47.37');
  const [siteLon, setSiteLon] = useState('8.60');
  const fixed = useProject((state) => state.project.inputs.ground?.fixed) ?? NO_SITES;

  const moveRank = (index: number, by: -1 | 1): void => {
    update((draft) => {
      const list = draft.inputs.decision.ranking;
      const to = index + by;
      if (to < 0 || to >= list.length) {
        return;
      }
      const [item] = list.splice(index, 1);
      if (item !== undefined) {
        list.splice(to, 0, item);
      }
    });
  };

  return (
    <div className="inputs" data-testid="input-panels">
      <fieldset className="inputs__section">
        <legend className="inputs__legend">Coverage type</legend>
        <div className="field">
          <label className="field__label" htmlFor="coverage-mode">
            Mode
          </label>
          <select
            id="coverage-mode"
            className="field__input"
            data-testid="field-coverage.mode"
            value={coverageMode}
            onChange={(event) => {
              const mode = event.target.value === 'windows' ? 'windows' : 'continuous';
              // Coverage is a union: each mode needs its own fields, so the
              // PRD section 2.2 defaults are seeded rather than written alone.
              update((draft) => {
                draft.inputs.coverage =
                  mode === 'windows'
                    ? { mode: 'windows', maxGapMin: 30, minContactMin: 2 }
                    : { mode: 'continuous', nInView: 1 };
                for (const field of mode === 'windows' ? ['coverage.maxGapMin', 'coverage.minContactMin'] : ['coverage.nInView']) {
                  if (!draft.assumed.includes(field)) {
                    draft.assumed.push(field);
                  }
                }
              });
            }}
          >
            <option value="continuous">Continuous: N in view</option>
            <option value="windows">Windows: maximum gap</option>
          </select>
        </div>
        {coverageMode === 'windows' ? (
          <Rows ids={['coverage.maxGapMin', 'coverage.minContactMin']} />
        ) : (
          <Rows ids={['coverage.nInView']} />
        )}
        <Rows ids={['minElevationDeg']} />
      </fieldset>

      <fieldset className="inputs__section">
        <legend className="inputs__legend">Orbit</legend>
        <Rows ids={['orbit.class']} />
        <PathSelect path="orbit.family" label="Constellation family" options={FAMILIES} />
        <Rows ids={['orbit.altitudeKm', 'orbit.inclinationDeg', 'orbit.designLifeYr']} />
      </fieldset>

      <fieldset className="inputs__section">
        <legend className="inputs__legend">Communications</legend>
        <Rows ids={['comms.downlinkMHz', 'comms.uplinkMHz', 'comms.channelMHz', 'comms.throughput.bps']} />
        <Rows ids={['comms.linkType', 'comms.availabilityPct']} />
        {commsPresent ? <Rows ids={['comms.users', 'comms.activity']} /> : null}
        {linkType === 'storeForward' ? <Rows ids={['comms.storeForward.mbPerTerminalDay', 'comms.storeForward.maxLatencyMin']} /> : null}
      </fieldset>

      <fieldset className="inputs__section">
        <legend className="inputs__legend">Terminal</legend>
        <Rows ids={['terminal.class']} />
        <PathSelect path="terminal.mobility" label="Mobility" options={MOBILITY} />
      </fieldset>

      <fieldset className="inputs__section">
        <legend className="inputs__legend">Ground segment</legend>
        <p className="field__hint">Fixed gateway sites. Their latitude and longitude go in as a pair.</p>
        <div className="inputs__sites">
          <label className="field__label" htmlFor="site-lat">
            Lat
            <input id="site-lat" value={siteLat} onChange={(event) => setSiteLat(event.target.value)} />
          </label>
          <label className="field__label" htmlFor="site-lon">
            Lon
            <input id="site-lon" value={siteLon} onChange={(event) => setSiteLon(event.target.value)} />
          </label>
          <button
            type="button"
            data-testid="add-gateway"
            onClick={() => {
              const latitude = Number(siteLat);
              const longitude = Number(siteLon);
              if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
                return;
              }
              update((draft) => {
                const sites = draft.inputs.ground?.fixed ?? [];
                draft.inputs.ground = { ...draft.inputs.ground, fixed: [...sites, [longitude, latitude]] };
              });
            }}
          >
            Add site
          </button>
        </div>
        <ul className="inputs__list" data-testid="gateway-list">
          {fixed.map((site, index) => (
            <li key={`${site[0]}-${site[1]}-${index}`}>
              {site[1].toFixed(3)}, {site[0].toFixed(3)}
            </li>
          ))}
        </ul>
      </fieldset>

      <fieldset className="inputs__section">
        <legend className="inputs__legend">Priorities</legend>
        <Rows ids={['decision.audience']} />
        <p className="field__hint">Ranking: the lower the item, the sooner it gives way.</p>
        <ol className="inputs__ranking" data-testid="ranking">
          {ranking.map((item, index) => (
            <li key={item} className="inputs__rank">
              <span>{RANKING_LABELS[item] ?? item}</span>
              <span>
                <button
                  type="button"
                  aria-label={`Move ${RANKING_LABELS[item] ?? item} up`}
                  onClick={() => moveRank(index, -1)}
                  disabled={index === 0}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Move ${RANKING_LABELS[item] ?? item} down`}
                  onClick={() => moveRank(index, 1)}
                  disabled={index === ranking.length - 1}
                >
                  ↓
                </button>
              </span>
            </li>
          ))}
        </ol>
      </fieldset>
    </div>
  );
}
