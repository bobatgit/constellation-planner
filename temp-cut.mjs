import { readFileSync, writeFileSync } from 'node:fs';

const file = 'packages/engine/src/orbit/coverage-run.ts';
let text = readFileSync(file, 'utf8');
const before = text.length;

/** Cut the span from a start marker to an end marker, keeping the end marker. */
function cut(startMarker, endMarker) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker, start);
  if (start < 0 || end < 0) {
    throw new Error(`markers not found: ${startMarker.slice(0, 40)}`);
  }
  text = text.slice(0, start) + text.slice(end);
}

// 1. The grid branch that sorted satellites into buckets each step.
cut("    } else if (strategy === 'grid') {", '\n\n    for (let pointIndex');

// 2. The grid branch inside the point loop.
cut("      } else {\n        const latitude = pointLatDeg[pointIndex] as number;", '      if (inView > 0) {');

// 3. The grid helpers.
cut('/**\n * Bin index for a latitude', '/**\n * Run coverage over every grid point.');

// 4. Declarations that only the grid used.
text = text
  .split('\n')
  .filter((line) => {
    const trimmed = line.trim();
    return !(
      trimmed.startsWith('const pointLonDeg') ||
      trimmed.startsWith('const binDeg') ||
      trimmed.startsWith('const rows =') ||
      trimmed.startsWith('const columns =') ||
      trimmed.startsWith('const rowHeightDeg') ||
      trimmed.startsWith('const columnWidthDeg') ||
      trimmed.startsWith('const buckets')
    );
  })
  .join('\n');

// 5. The comment block that described the grid.
text = text.replace(
  /  \/\/ Grid bins: never finer than the reach[\s\S]*?never coarser than 30 degrees\.\n/,
  '',
);

writeFileSync(file, text);
console.log(`trimmed ${before - text.length} characters`);
console.log('grid references remaining:', (text.match(/grid/gi) ?? []).length);
