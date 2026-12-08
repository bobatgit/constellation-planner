import { useRef, useState } from 'react';
import { cplanFileName, exportProject, importProject } from '../state/cplan';
import { HelpPanel } from '../help/HelpPanel';
import { useProject } from '../state/provider';
import '../shell/topbar.css';

/**
 * Top bar: project name, readiness meter, audience mode, save and open.
 *
 * The meter names the level reached and the input that would move the design
 * furthest, which is the PRD section 5.2 requirement; the level comes from the
 * engine, not from a count in the UI.
 */

const READINESS_STEPS = [
  { level: 'R0', label: 'Targets' },
  { level: 'R1', label: 'Coverage and orbit' },
  { level: 'R2', label: 'Link and terminal' },
  { level: 'R3', label: 'Full design' },
] as const;

const AUDIENCE_MODES = [
  { value: 'engineer', label: 'Engineer' },
  { value: 'business', label: 'Business' },
  { value: 'hobbyist', label: 'Hobbyist' },
] as const;

const ORDER: Record<string, number> = { R0: 0, R1: 1, R2: 2, R3: 3 };

/**
 * The top bar.
 * @returns the header
 */
export function TopBar() {
  const project = useProject((state) => state.project);
  const readiness = useProject((state) => state.readiness);
  const update = useProject((state) => state.update);
  const replace = useProject((state) => state.replace);
  const fileRef = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string>();
  const reached = ORDER[readiness.level] ?? 0;

  const save = (): void => {
    const text = exportProject(project);
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = cplanFileName(project.meta.name);
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const open = async (file: File): Promise<void> => {
    try {
      const { project: loaded, resultsTrustworthy } = importProject(await file.text());
      replace(loaded);
      setProblem(
        resultsTrustworthy
          ? undefined
          : 'The file carries results that do not match its inputs, so they were kept but marked unverified.',
      );
    } catch (error) {
      setProblem(`${file.name}: ${error instanceof Error ? error.message : 'could not be read'}`);
    }
  };

  return (
    <header className="top-bar" data-testid="topbar">
      <div className="top-bar__identity">
        <span className="top-bar__app-name">Constellation Planner</span>
        <input
          className="top-bar__project-name"
          type="text"
          aria-label="Project name"
          placeholder="Untitled project"
          data-testid="project-name"
          value={project.meta.name}
          onChange={(event) => {
            const name = event.target.value;
            update((draft) => {
              draft.meta.name = name;
            });
          }}
        />
      </div>

      {/* Help sits beside the readiness meter, where a user looks when the design will not size. */}
      <HelpPanel />

      <div className="top-bar__readiness">
        <ol className="readiness" aria-label="Readiness level" data-testid="readiness">
          {READINESS_STEPS.map((step, index) => (
            <li
              key={step.level}
              className={index <= reached ? 'readiness__step readiness__step--reached' : 'readiness__step'}
              aria-current={index === reached ? 'step' : undefined}
              title={step.label}
              data-testid={`readiness-${step.level}`}
            >
              {step.level}
            </li>
          ))}
        </ol>
        <p className="top-bar__next" data-testid="readiness-next">
          {readiness.next === undefined ? 'Every input needed for a full design is present.' : readiness.next.message}
        </p>
      </div>

      <div className="top-bar__actions">
        <label className="top-bar__field">
          <span>Audience</span>
          <select
            aria-label="Audience mode"
            data-testid="audience"
            value={project.inputs.decision.audience}
            onChange={(event) =>
              update((draft) => {
                draft.inputs.decision.audience =
                  event.target.value === 'business' ? 'business' : event.target.value === 'hobbyist' ? 'hobbyist' : 'engineer';
              })
            }
          >
            {AUDIENCE_MODES.map((mode) => (
              <option key={mode.value} value={mode.value}>
                {mode.label}
              </option>
            ))}
          </select>
        </label>

        <button type="button" onClick={save} data-testid="save">
          Save
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} data-testid="open">
          Open
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".cplan,application/json"
          className="top-bar__file"
          data-testid="open-file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file !== undefined) {
              void open(file);
            }
          }}
        />
        <button type="button" disabled title="Exports arrive in Phase 8">
          Export
        </button>
        <button type="button" disabled title="The AI assistant arrives in Phase 7">
          AI
        </button>
      </div>

      {problem === undefined ? null : (
        <p className="top-bar__problem" role="alert" data-testid="topbar-error">
          {problem}
        </p>
      )}
    </header>
  );
}
