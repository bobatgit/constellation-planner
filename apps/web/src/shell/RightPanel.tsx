const RESULT_TABS = [
  'Coverage',
  'Link',
  'Capacity',
  'Payload and bus',
  'Gateways',
  'Terminal',
  'Warnings',
  'AI',
] as const;

/**
 * Right results panel. The recommended design card and the trade-off table
 * arrive in Phase 3; the tab list is shown so the layout matches PRD 9.1.
 */
export function RightPanel() {
  return (
    <aside className="panel panel--right" aria-label="Results" data-testid="right-panel">
      <section className="design-card" aria-labelledby="recommended-heading">
        <h2 className="panel__title" id="recommended-heading">
          Recommended design
        </h2>
        <p className="design-card__empty">
          Add a target and a coverage type. A design appears within a second, marked
          Estimated until the simulation check confirms it.
        </p>
      </section>

      <nav className="result-tabs" aria-label="Result sections">
        <ul className="result-tabs__list">
          {RESULT_TABS.map((tab) => (
            <li key={tab} className="result-tabs__item">
              {tab}
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
