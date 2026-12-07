/**
 * CSV writers, PRD section 12, work package W8.2.
 *
 * One writer per table, RFC 4180 quoting, CRLF line endings and a byte-order mark so a spreadsheet on
 * any platform reads the file as UTF-8. Units live in the header rather than in the cells, because a
 * column of bare numbers whose unit is in a comment is a column that will be misread.
 */

/** One table to write. */
export interface CsvTable {
  /** File name without the extension, used for the bundle. */
  name: string;
  /** Column headers, with units where a column has one. */
  headers: readonly string[];
  /** Rows, each the same width as the headers. */
  rows: ReadonlyArray<ReadonlyArray<string | number>>;
}

/** The byte-order mark a spreadsheet needs to treat the file as UTF-8. */
export const UTF8_BOM = '\uFEFF';

/**
 * Escape one cell for RFC 4180.
 *
 * A cell is quoted when it contains a comma, a quote or a line break; embedded quotes are doubled.
 * @param value the cell
 * @returns the escaped cell
 */
export function csvCell(value: string | number): string {
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Write one table as CSV.
 * @param table the table
 * @param options whether to prefix the byte-order mark, and the line ending
 * @returns the file text
 */
export function writeCsv(table: CsvTable, options: { bom?: boolean } = {}): string {
  const width = table.headers.length;
  for (const row of table.rows) {
    if (row.length !== width) {
      throw new Error(`Row in ${table.name} has ${row.length} cells, expected ${width}`);
    }
  }
  const lines = [table.headers.map(csvCell).join(','), ...table.rows.map((row) => row.map(csvCell).join(','))];
  const text = `${lines.join('\r\n')}\r\n`;
  return options.bom === false ? text : `${UTF8_BOM}${text}`;
}

/**
 * Write a bundle of tables.
 * @param tables the tables
 * @returns a map from file name to file text, each name ending in `.csv`
 */
export function writeCsvBundle(tables: readonly CsvTable[]): Map<string, string> {
  const files = new Map<string, string>();
  for (const table of tables) {
    const fileName = table.name.endsWith('.csv') ? table.name : `${table.name}.csv`;
    files.set(fileName, writeCsv(table));
  }
  return files;
}
