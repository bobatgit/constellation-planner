import { AiPanel } from '../ai/AiPanel';
import { ExportPanel } from '../export/ExportPanel';
import { HelpPanel } from '../help/HelpPanel';
import { ResultsPanel } from '../results/ResultsPanel';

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
 * Right results panel: the recommended design with its badge, overrides and
 * advice, then the tab list from PRD section 9.1 so the layout is settled.
 * @returns the panel
 */
export function RightPanel() {
  return (
    <aside className="panel panel--right" aria-label="Results" data-testid="right-panel">
      <ResultsPanel />
      <AiPanel />
      <ExportPanel />
      <HelpPanel />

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
