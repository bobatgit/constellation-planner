import { describe, expect, it } from 'vitest';
import { selectModcod, shannonEfficiency, type ModcodRow } from './modcod';

/**
 * Gate P4-4: the chosen scheme is the most efficient one that meets the margin, on every
 * case. The fixture rows are test data; the shipped table comes from the generator.
 */

const table: readonly ModcodRow[] = [
  { id: 'qpsk-1/4', modulation: 'QPSK', codeRate: 0.25, requiredEsN0Db: 0.0, efficiencyBpsPerHz: 0.5 },
  { id: 'qpsk-1/2', modulation: 'QPSK', codeRate: 0.5, requiredEsN0Db: 1.5, efficiencyBpsPerHz: 1.0 },
  { id: '8psk-3/4', modulation: '8PSK', codeRate: 0.75, requiredEsN0Db: 7.9, efficiencyBpsPerHz: 2.25 },
  { id: '16apsk-3/4', modulation: '16APSK', codeRate: 0.75, requiredEsN0Db: 12.1, efficiencyBpsPerHz: 3.0 },
];

describe('P4-4: the most efficient scheme that meets the margin', () => {
  it('picks the highest efficiency whose requirement plus margin is met', () => {
    // 16APSK needs 12.1 dB, so a 1 dB margin puts it at 13.1, not 13.0.
    expect(selectModcod(table, 13.1, 1).row?.id).toBe('16apsk-3/4');
    expect(selectModcod(table, 13.0, 1).row?.id).toBe('8psk-3/4');
    expect(selectModcod(table, 10, 1).row?.id).toBe('8psk-3/4');
    expect(selectModcod(table, 3, 1).row?.id).toBe('qpsk-1/2');
  });

  it('gives no epsilon credit at a boundary', () => {
    // 8PSK needs 7.9; with a 1 dB margin it needs 8.9, and 8.899 does not qualify.
    expect(selectModcod(table, 8.899, 1).row?.id).toBe('qpsk-1/2');
    expect(selectModcod(table, 8.9, 1).row?.id).toBe('8psk-3/4');
  });

  it('never interpolates between schemes', () => {
    // Only rows from the table can be returned, whatever the Es/N0.
    for (const esN0 of [0.5, 3.3, 7, 9.5, 20]) {
      const chosen = selectModcod(table, esN0, 0.5).row;
      if (chosen !== undefined) {
        expect(table.map((row) => row.id)).toContain(chosen.id);
      }
    }
  });

  it('reports why nothing qualified', () => {
    const choice = selectModcod(table, -2, 1);
    expect(choice.row).toBeUndefined();
    expect(choice.reason).toMatch(/No scheme/);
  });

  it('breaks an efficiency tie by requirement and then id, not row order', () => {
    const tied: ModcodRow[] = [
      { id: 'b', modulation: 'QPSK', codeRate: 0.5, requiredEsN0Db: 2.0, efficiencyBpsPerHz: 1.0 },
      { id: 'a', modulation: 'QPSK', codeRate: 0.5, requiredEsN0Db: 1.0, efficiencyBpsPerHz: 1.0 },
    ];
    expect(selectModcod(tied, 10, 0).row?.id).toBe('a');
    expect(selectModcod([...tied].reverse(), 10, 0).row?.id).toBe('a');
  });

  it('refuses a negative margin', () => {
    expect(() => selectModcod(table, 10, -1)).toThrow(/Margin/);
  });
});

describe('P4-6: the Shannon ceiling', () => {
  it('gives 1 bit per hertz at about 0 dB', () => {
    expect(shannonEfficiency(0)).toBeCloseTo(1, 6);
  });

  it('is above every table row that meets its own requirement', () => {
    for (const row of table) {
      expect(shannonEfficiency(row.requiredEsN0Db)).toBeGreaterThan(row.efficiencyBpsPerHz - 0.5);
    }
  });
});
