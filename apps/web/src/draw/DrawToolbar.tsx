import type { DrawTool } from './useDrawing';
import './draw.css';

/** One toolbar button. */
interface ToolButton {
  tool: DrawTool;
  label: string;
  hint: string;
  key: string;
}

const TOOLS: ToolButton[] = [
  { tool: 'select', label: 'Select', hint: 'Select and edit a target', key: 'v' },
  { tool: 'point', label: 'Point', hint: 'Place a point target', key: 'p' },
  { tool: 'circle', label: 'Circle', hint: 'Draw a circle target with a radius', key: 'c' },
  { tool: 'polygon', label: 'Polygon', hint: 'Draw a polygon target', key: 'g' },
  { tool: 'corridor', label: 'Corridor', hint: 'Draw a corridor with a width', key: 'l' },
];

/** Props for the toolbar. */
export interface DrawToolbarProps {
  tool: DrawTool;
  onTool: (tool: DrawTool) => void;
  onDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * Drawing toolbar, PRD section 9.2. Every control is a button, so the whole
 * toolbar works from the keyboard; the shortcuts are extra, never required.
 * @returns the toolbar
 */
export function DrawToolbar({ tool, onTool, onDelete, onUndo, onRedo, canUndo, canRedo }: DrawToolbarProps) {
  return (
    <div className="draw-toolbar" role="toolbar" aria-label="Drawing tools" data-testid="draw-toolbar">
      {TOOLS.map((item) => (
        <button
          key={item.tool}
          type="button"
          className="draw-toolbar__button"
          aria-pressed={tool === item.tool}
          aria-label={`${item.label}: ${item.hint}`}
          title={`${item.label} (${item.key.toUpperCase()})`}
          data-testid={`tool-${item.tool}`}
          onClick={() => onTool(item.tool)}
        >
          {item.label}
        </button>
      ))}
      <button
        type="button"
        className="draw-toolbar__button"
        aria-label="Delete the selected target"
        data-testid="tool-delete"
        onClick={onDelete}
      >
        Delete
      </button>
      <button
        type="button"
        className="draw-toolbar__button"
        aria-label="Undo"
        data-testid="tool-undo"
        onClick={onUndo}
        disabled={!canUndo}
      >
        Undo
      </button>
      <button
        type="button"
        className="draw-toolbar__button"
        aria-label="Redo"
        data-testid="tool-redo"
        onClick={onRedo}
        disabled={!canRedo}
      >
        Redo
      </button>
    </div>
  );
}
