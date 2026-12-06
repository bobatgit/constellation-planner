import { useState } from 'react';
import { useProject } from '../state/provider';
import { ImportError, importFile, type ImportResult } from './parse';
import './import.css';

/**
 * Import panel, PRD section 2.1: GeoJSON, KML, KMZ and CSV, with a preview
 * before anything is added and a named error when a file cannot be used.
 */

interface Preview extends ImportResult {
  file: string;
}

/**
 * The import section of the left panel.
 * @returns the import panel
 */
export function ImportPanel() {
  const update = useProject((state) => state.update);
  const [preview, setPreview] = useState<Preview>();
  const [problem, setProblem] = useState<string>();

  const read = async (file: File): Promise<void> => {
    setProblem(undefined);
    setPreview(undefined);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = importFile(file.name, bytes);
      setPreview({ ...result, file: file.name });
    } catch (error) {
      if (error instanceof ImportError) {
        setProblem(error.message);
        return;
      }
      setProblem(`${file.name}: ${error instanceof Error ? error.message : 'could not be read'}`);
    }
  };

  const add = (): void => {
    if (preview === undefined) {
      return;
    }
    update((draft) => {
      draft.inputs.targets.push(...preview.targets);
    });
    setPreview(undefined);
  };

  return (
    <section className="import" aria-labelledby="import-heading" data-testid="import-panel">
      <h3 className="import__heading" id="import-heading">
        Import
      </h3>
      <label className="import__label">
        GeoJSON, KML, KMZ or CSV
        <input
          type="file"
          accept=".geojson,.json,.kml,.kmz,.csv"
          data-testid="import-file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file !== undefined) {
              void read(file);
            }
          }}
        />
      </label>

      {problem === undefined ? null : (
        <p className="import__problem" role="alert" data-testid="import-error">
          {problem}
        </p>
      )}

      {preview === undefined ? null : (
        <div className="import__preview" data-testid="import-preview">
          <p className="import__summary">
            {preview.file}: {preview.targets.length} target{preview.targets.length === 1 ? '' : 's'} ready to add
          </p>
          <ul className="import__list">
            {preview.targets.slice(0, 5).map((target) => (
              <li key={target.id}>
                {target.name} ({target.kind})
              </li>
            ))}
            {preview.targets.length > 5 ? <li>and {preview.targets.length - 5} more</li> : null}
          </ul>
          {preview.warnings.length === 0 ? null : (
            <ul className="import__warnings">
              {preview.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
          <button type="button" className="import__add" data-testid="import-add" onClick={add}>
            Add {preview.targets.length} to the project
          </button>
        </div>
      )}
    </section>
  );
}
