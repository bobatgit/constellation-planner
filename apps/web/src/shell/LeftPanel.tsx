import { TargetTable } from '../table/TargetTable';

const SECTIONS = [
  { id: 'coverage-type', label: 'Coverage type', hint: 'Continuous or windows, with defaults applied' },
  { id: 'orbit', label: 'Orbit', hint: 'Auto, low, medium or geostationary' },
  { id: 'comms', label: 'Communications', hint: 'Band, channel width and throughput' },
  { id: 'terminal', label: 'Terminal', hint: 'Antenna class and overrides' },
  { id: 'ground', label: 'Ground segment', hint: 'Gateway candidates and fixed sites' },
  { id: 'priorities', label: 'Priorities', hint: 'Ranking and objective weights' },
] as const;

/**
 * Left input panel: the target table, then the sections whose forms arrive in
 * later work packages.
 * @returns the left panel
 */
export function LeftPanel() {
  return (
    <nav className="panel panel--left" aria-label="Inputs" data-testid="left-panel">
      <h2 className="panel__title">Inputs</h2>
      <TargetTable />
      <ul className="section-list">
        {SECTIONS.map((section) => (
          <li key={section.id} className="section-list__item">
            <span className="section-list__label">{section.label}</span>
            <span className="section-list__hint">{section.hint}</span>
          </li>
        ))}
      </ul>
    </nav>
  );
}
