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

/**
 * Top bar: project name, readiness meter, audience mode, save, export and AI
 * toggle. Controls that belong to later phases are disabled with a reason.
 */
export function TopBar() {
  return (
    <header className="top-bar" data-testid="topbar">
      <div className="top-bar__identity">
        <span className="top-bar__app-name">Constellation Planner</span>
        <input
          className="top-bar__project-name"
          type="text"
          aria-label="Project name"
          placeholder="Untitled project"
          defaultValue=""
        />
      </div>

      <ol className="readiness" aria-label="Readiness level">
        {READINESS_STEPS.map((step, index) => (
          <li
            key={step.level}
            className="readiness__step"
            aria-current={index === 0 ? 'step' : undefined}
            title={step.label}
          >
            {step.level}
          </li>
        ))}
      </ol>

      <div className="top-bar__actions">
        <label className="top-bar__field">
          <span>Audience</span>
          <select aria-label="Audience mode" defaultValue="engineer">
            {AUDIENCE_MODES.map((mode) => (
              <option key={mode.value} value={mode.value}>
                {mode.label}
              </option>
            ))}
          </select>
        </label>

        <button type="button" disabled title="Saving arrives in Phase 1">
          Save
        </button>
        <button type="button" disabled title="Exports arrive in Phase 8">
          Export
        </button>
        <button type="button" disabled title="The AI assistant arrives in Phase 7">
          AI
        </button>
      </div>
    </header>
  );
}
