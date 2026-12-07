import { useCallback, useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { buildExportBundle, type BundleFile } from '@cp/exporters';
import { createEngineClient } from '../engine/client';
import { useProject } from '../state/provider';
import { clockStore } from '../time/clockStore';
import './export.css';

/**
 * Export dialog, PRD section 12, work package W8.7.
 *
 * The dialog prepares every file from the current design and offers each one, with its size, so a user
 * knows what they are taking. A file that had to be coarsened says so beside the download: a silent loss of
 * detail in an export is the kind of thing a reader discovers after they have quoted it.
 */

/** One client per consumer, D12 and D71. */
const engineClient = createEngineClient();

/** A prepared file with a downloadable address. */
interface Prepared {
  /** The file. */
  file: BundleFile;
  /** Object URL, revoked when the dialog is re-prepared or unmounted. */
  url: string;
}

/** Format a byte count for a reader. */
function formatBytes(bytes: number): string {
  if (bytes < 1_024) {
    return `${bytes} B`;
  }
  if (bytes < 1_048_576) {
    return `${(bytes / 1_024).toFixed(1)} kB`;
  }
  return `${(bytes / 1_048_576).toFixed(1)} MB`;
}

/**
 * The export panel.
 * @returns the dialog
 */
export function ExportPanel() {
  const inputs = useProject((state) => state.project.inputs);
  const projectName = useProject((state) => state.project.meta.name);
  // The export describes the instant on the scrubber, not a fixed one: D47's clock is the single source.
  const epochUnixSeconds = useStore(clockStore, (state) => state.instantUnixSeconds());
  const [prepared, setPrepared] = useState<Prepared[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const prepare = useCallback(async (): Promise<void> => {
    setBusy(true);
    setProblem(undefined);
    try {
      const solved = await engineClient.solve(inputs);
      const design = solved.candidates.find((candidate) => candidate.id === solved.recommendedId);
      const files = buildExportBundle({
        inputs,
        ...(design === undefined
          ? {}
          : {
              design: {
                id: design.id,
                planes: design.planes,
                perPlane: design.perPlane,
                altitudeKm: design.altitudeKm,
                inclinationDeg: design.inclinationDeg,
                totalSatellites: design.totalSatellites,
              },
            }),
        epochUnixSeconds,
        projectName: projectName === '' ? 'Constellation' : projectName,
      });
      for (const earlier of prepared) {
        URL.revokeObjectURL(earlier.url);
      }
      setPrepared(
        files.map((file) => ({
          file,
          url: URL.createObjectURL(
            file.bytes === undefined
              ? new Blob([file.text], { type: 'text/plain;charset=utf-8' })
              : new Blob([file.bytes.slice().buffer], { type: 'application/vnd.google-earth.kmz' }),
          ),
        })),
      );
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }, [inputs, prepared, projectName]);

  useEffect(() => {
    // Revoke on unmount as well as on re-prepare: an object URL keeps its blob alive until it is freed.
    return () => {
      for (const item of prepared) {
        URL.revokeObjectURL(item.url);
      }
    };
  }, [prepared]);

  return (
    <section className="export" aria-labelledby="export-heading" data-testid="export-panel">
      <h3 className="export__title" id="export-heading">
        Export
      </h3>
      <button type="button" className="export__button" onClick={() => void prepare()} disabled={busy} data-testid="export-prepare">
        {busy ? 'Preparing…' : 'Prepare exports'}
      </button>

      {problem === undefined ? null : (
        <p className="export__problem" role="alert" data-testid="export-problem">
          {problem}
        </p>
      )}

      {prepared.length === 0 ? null : (
        <ul className="export__files" data-testid="export-files">
          {prepared.map(({ file, url }) => (
            <li key={file.name} className="export__file">
              <a className="export__download" href={url} download={file.name} data-testid={`export-${file.name}`}>
                {file.name}
              </a>
              <span className="export__size">
                {formatBytes(file.bytes === undefined ? new TextEncoder().encode(file.text).length : file.bytes.length)}
              </span>
              {file.warning === undefined ? null : <span className="export__warning">{file.warning}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
