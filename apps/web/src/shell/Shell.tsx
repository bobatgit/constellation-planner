import { CentrePane } from './CentrePane';
import { LeftPanel } from './LeftPanel';
import { RightPanel } from './RightPanel';
import { TopBar } from './TopBar';
import './shell.css';

/**
 * Four region application shell from PRD section 9.1: top bar, input panel,
 * centre map area and results panel. Phase 0 shows empty states only.
 */
export function Shell() {
  return (
    <div className="app-shell" data-testid="shell">
      <TopBar />
      <LeftPanel />
      <CentrePane />
      <RightPanel />
    </div>
  );
}
