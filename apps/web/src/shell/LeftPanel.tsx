import { ImportPanel } from '../import/ImportPanel';
import { PastePanel } from '../paste/PastePanel';
import { RegionPicker } from '../region/RegionPicker';
import { PlaceSearch } from '../search/PlaceSearch';
import { InputPanels } from '../inputs/InputPanels';
import { TargetTable } from '../table/TargetTable';

/**
 * Left input panel: the target table, then the six input sections of
 * PRD section 2.
 * @returns the left panel
 */
export function LeftPanel() {
  return (
    <nav className="panel panel--left" aria-label="Inputs" data-testid="left-panel">
      <h2 className="panel__title">Inputs</h2>
      <PlaceSearch />
      <RegionPicker />
      <TargetTable />
      <PastePanel />
      <ImportPanel />
      <InputPanels />
    </nav>
  );
}
