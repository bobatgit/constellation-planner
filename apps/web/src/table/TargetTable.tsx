import type { Target } from '@cp/schema';
import { useEffect, useState } from 'react';
import { checkField } from '../inputs/fields';
import { useProject } from '../state/provider';
import './table.css';

/**
 * Target table, PRD sections 2.1 and 9.4.
 *
 * Every cell commits on blur or Enter, so one edit is one undo step. The table
 * is the keyboard path for creating and editing targets: no pointer is needed
 * for any row.
 */

/** One editable row. */
function Row({ target, index, count }: { target: Target; index: number; count: number }) {
  const update = useProject((state) => state.update);
  const removeTarget = useProject((state) => state.removeTarget);
  const [name, setName] = useState(target.name);
  const [size, setSize] = useState<string>(
    target.kind === 'circle' ? String(target.radiusKm) : target.kind === 'corridor' ? String(target.widthKm) : '',
  );
  const [lat, setLat] = useState<string>('position' in target ? String(target.position[1]) : '');
  const [lon, setLon] = useState<string>('position' in target ? String(target.position[0]) : '');
  const [region, setRegion] = useState<string>(target.kind === 'region' ? target.regionCode : '');
  const [problem, setProblem] = useState<string>();

  // Undo restores the same target id, so a mounted row must resync its drafts
  // or the next blur writes the undone value back over the store.
  useEffect(() => {
    setName(target.name);
    if (target.kind === 'circle') {
      setSize(String(target.radiusKm));
    } else if (target.kind === 'corridor') {
      setSize(String(target.widthKm));
    }
    if ('position' in target) {
      setLat(String(target.position[1]));
      setLon(String(target.position[0]));
    }
    if (target.kind === 'region') {
      setRegion(target.regionCode);
    }
  }, [target]);

  const sizeField = target.kind === 'circle' ? 'targets.radiusKm' : 'targets.widthKm';
  const sizeLabel = target.kind === 'circle' ? 'Radius' : 'Width';

  const commitSize = (): void => {
    if (size === '') {
      return;
    }
    const value = Number(size);
    const check = checkField(sizeField, value);
    if (!check.ok) {
      setProblem(check.message);
      return;
    }
    setProblem(undefined);
    update((draft) => {
      const item = draft.inputs.targets[index];
      if (item === undefined) {
        return;
      }
      if (item.kind === 'circle') {
        item.radiusKm = value;
      } else if (item.kind === 'corridor') {
        item.widthKm = Math.max(1, value);
      }
    });
  };

  const commitPosition = (): void => {
    if (lat === '' || lon === '') {
      return;
    }
    const latitude = Number(lat);
    const longitude = Number(lon);
    if (Number.isNaN(latitude) || Number.isNaN(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      setProblem('Latitude must be between -90 and 90, longitude between -180 and 180.');
      return;
    }
    setProblem(undefined);
    update((draft) => {
      const item = draft.inputs.targets[index];
      if (item !== undefined && 'position' in item) {
        item.position = [longitude, latitude];
      }
    });
  };

  const move = (by: -1 | 1): void => {
    update((draft) => {
      const targets = draft.inputs.targets;
      const from = index;
      const to = index + by;
      if (to < 0 || to >= targets.length) {
        return;
      }
      const [item] = targets.splice(from, 1);
      if (item !== undefined) {
        targets.splice(to, 0, item);
      }
    });
  };

  const anchor =
    'position' in target
      ? `${target.position[1].toFixed(3)}, ${target.position[0].toFixed(3)}`
      : target.kind === 'region'
        ? target.regionCode
        : `${target.kind === 'polygon' ? target.polygon[0]?.length ?? 0 : target.path.length} points`;

  return (
    <tr data-testid={`target-row-${index}`}>
      <td>
        <input
          aria-label={`Name of target ${index + 1}`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => {
            const value = name.trim() === '' ? `Target ${index + 1}` : name.trim().slice(0, 200);
            setName(value);
            update((draft) => {
              const item = draft.inputs.targets[index];
              if (item !== undefined) {
                item.name = value;
              }
            });
          }}
        />
      </td>
      <td className="target-table__kind">{target.kind}</td>
      <td className="target-table__anchor">
        {'position' in target ? (
          <span className="target-table__pair">
            <input
              aria-label={`Latitude of target ${index + 1}`}
              className="target-table__number"
              value={lat}
              onChange={(event) => setLat(event.target.value)}
              onBlur={commitPosition}
            />
            <input
              aria-label={`Longitude of target ${index + 1}`}
              className="target-table__number"
              value={lon}
              onChange={(event) => setLon(event.target.value)}
              onBlur={commitPosition}
            />
          </span>
        ) : target.kind === 'region' ? (
          <input
            aria-label={`Region code of target ${index + 1}`}
            value={region}
            onChange={(event) => setRegion(event.target.value)}
            onBlur={() =>
              update((draft) => {
                const item = draft.inputs.targets[index];
                if (item !== undefined && item.kind === 'region') {
                  item.regionCode = region.trim() === '' ? 'CH' : region.trim();
                }
              })
            }
          />
        ) : (
          <span>{anchor}</span>
        )}
      </td>
      <td>
        {target.kind === 'circle' || target.kind === 'corridor' ? (
          <input
            aria-label={`${sizeLabel} of target ${index + 1} in kilometres`}
            aria-invalid={problem !== undefined}
            className="target-table__number"
            value={size}
            onChange={(event) => setSize(event.target.value)}
            onBlur={commitSize}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                commitSize();
              }
            }}
          />
        ) : (
          <span className="target-table__muted">—</span>
        )}
      </td>
      <td>
        <select
          aria-label={`Priority of target ${index + 1}`}
          value={target.priority}
          onChange={(event) =>
            update((draft) => {
              const item = draft.inputs.targets[index];
              if (item !== undefined) {
                item.priority = event.target.value === 'should' ? 'should' : 'must';
              }
            })
          }
        >
          <option value="must">Must</option>
          <option value="should">Should</option>
        </select>
      </td>
      <td className="target-table__actions">
        <button type="button" aria-label={`Move target ${index + 1} up`} onClick={() => move(-1)} disabled={index === 0}>
          ↑
        </button>
        <button
          type="button"
          aria-label={`Move target ${index + 1} down`}
          onClick={() => move(1)}
          disabled={index === count - 1}
        >
          ↓
        </button>
        <button type="button" aria-label={`Delete target ${index + 1}`} onClick={() => removeTarget(target.id)}>
          ✕
        </button>
      </td>
      {problem === undefined ? null : (
        <td className="target-table__problem" role="alert">
          {problem}
        </td>
      )}
    </tr>
  );
}

/** The table plus its keyboard-only add row. */
export function TargetTable() {
  const targets = useProject((state) => state.project.inputs.targets);
  const addTarget = useProject((state) => state.addTarget);
  const [lat, setLat] = useState('47.37');
  const [lon, setLon] = useState('8.60');
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string>();

  const add = (): void => {
    const latitude = Number(lat);
    const longitude = Number(lon);
    if (Number.isNaN(latitude) || Number.isNaN(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      setProblem('Latitude must be between -90 and 90, longitude between -180 and 180.');
      return;
    }
    setProblem(undefined);
    const id = `t-${Date.now().toString(36)}-${targets.length}`;
    addTarget({
      id,
      name: name.trim() === '' ? `Target ${targets.length + 1}` : name.trim(),
      kind: 'point',
      position: [longitude, latitude],
      priority: 'must',
    });
    setName('');
  };

  return (
    <section className="target-table" aria-labelledby="targets-heading" data-testid="target-table">
      <h3 className="target-table__heading" id="targets-heading">
        Coverage targets ({targets.length})
      </h3>

      {targets.length === 0 ? (
        <p className="target-table__empty">No targets yet. Draw on the map or add one below.</p>
      ) : (
        <table className="target-table__grid">
          <caption className="target-table__caption">
            Every cell edits in place. Tab moves between cells; moves reorder priority.
          </caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Type</th>
              <th scope="col">Position</th>
              <th scope="col">Size (km)</th>
              <th scope="col">Priority</th>
              <th scope="col">Order</th>
            </tr>
          </thead>
          <tbody>
            {targets.map((target, index) => (
              <Row key={target.id} target={target} index={index} count={targets.length} />
            ))}
          </tbody>
        </table>
      )}

      <fieldset className="target-table__add">
        <legend>Add a target without the map</legend>
        <label>
          Name
          <input value={name} onChange={(event) => setName(event.target.value)} data-testid="add-name" />
        </label>
        <label>
          Latitude
          <input value={lat} onChange={(event) => setLat(event.target.value)} data-testid="add-lat" />
        </label>
        <label>
          Longitude
          <input value={lon} onChange={(event) => setLon(event.target.value)} data-testid="add-lon" />
        </label>
        <button type="button" onClick={add} data-testid="add-target">
          Add target
        </button>
        {problem === undefined ? null : (
          <p className="target-table__problem" role="alert">
            {problem}
          </p>
        )}
      </fieldset>
    </section>
  );
}
