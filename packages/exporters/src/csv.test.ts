import { describe, expect, it } from 'vitest';
import { csvCell, UTF8_BOM, writeCsv, writeCsvBundle, type CsvTable } from './csv';

/**
 * P8-6: one writer per table, RFC 4180 quoting, CRLF and a byte-order mark, with units in the headers
 * so a column cannot be read as the wrong quantity.
 */

const table: CsvTable = {
  name: 'targets',
  headers: ['name', 'latitude (deg)', 'longitude (deg)', 'demand (Mbps)'],
  rows: [
    ['Zurich', 47.37, 8.54, 120],
    ['Bern', 46.95, 7.45, 40],
  ],
};

describe('cell escaping', () => {
  it('leaves a plain value alone', () => {
    expect(csvCell('Zurich')).toBe('Zurich');
    expect(csvCell(42)).toBe('42');
  });

  it('quotes a value containing a comma', () => {
    expect(csvCell('Basel, CH')).toBe('"Basel, CH"');
  });

  it('doubles an embedded quote', () => {
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
  });

  it('quotes a value containing a line break', () => {
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });
});

describe('writing a table', () => {
  it('starts with a byte-order mark so a spreadsheet reads it as UTF-8', () => {
    expect(writeCsv(table).startsWith(UTF8_BOM)).toBe(true);
  });

  it('can omit the mark when a consumer does not want it', () => {
    expect(writeCsv(table, { bom: false }).startsWith(UTF8_BOM)).toBe(false);
  });

  it('uses CRLF line endings and ends with one', () => {
    const text = writeCsv(table, { bom: false });
    expect(text).toContain('\r\n');
    expect(text.endsWith('\r\n')).toBe(true);
    expect(text.split('\r\n').filter((line) => line !== '')).toHaveLength(3);
  });

  it('carries the units in the header, not in the cells', () => {
    const [header] = writeCsv(table, { bom: false }).split('\r\n');
    expect(header).toBe('name,latitude (deg),longitude (deg),demand (Mbps)');
  });

  it('refuses a row that is not the width of the header', () => {
    expect(() => writeCsv({ ...table, rows: [['Zurich', 47.37]] })).toThrow(/expected 4/);
  });
});

describe('the bundle', () => {
  it('names each file with its extension', () => {
    const files = writeCsvBundle([table, { ...table, name: 'satellites.csv' }]);
    expect([...files.keys()]).toEqual(['targets.csv', 'satellites.csv']);
  });

  it('writes every table with the mark', () => {
    const files = writeCsvBundle([table]);
    expect(files.get('targets.csv')?.startsWith(UTF8_BOM)).toBe(true);
  });
});

describe('P8-6: a written number reads back as the same number', () => {
  it('survives a parse of its own text', () => {
    const values = [0, 1, -1, 47.37, -122.4194, 1e-6, 35_786, 0.1 + 0.2];
    const text = writeCsv({
      name: 'numbers',
      headers: ['value'],
      rows: values.map((value) => [value]),
    });
    const rows = text.replace(UTF8_BOM, '').split('\r\n').filter((line) => line !== '').slice(1);
    rows.forEach((row, index) => {
      expect(Number(row)).toBe(values[index]);
    });
  });
});
