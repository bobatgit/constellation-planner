/**
 * Link budget composition, PRD sections 3.3 and 4.7, work package W4.3.
 *
 * A budget is a list of line items in decibels and a C/N0 that follows from them. The
 * atmospheric, pointing and miscellaneous losses are inputs: until the ITU-R tables ship,
 * the caller supplies the loss it was given, and the module never substitutes a value it
 * cannot cite.
 */

import { combineCnoDbHz, freeSpaceLossDb } from './index';

/** One line of a link budget, in the order a reader expects. */
export interface LinkItem {
  /** Row label, for example `Free-space loss`. */
  label: string;
  /** Value in decibels; losses carry a negative sign. */
  db: number;
  /**
   * True for a subtotal such as EIRP, which is shown for the reader and must not be added
   * again: its components are already in the column.
   */
  subtotal?: boolean;
}

/** What one budget needs. */
export interface LinkBudgetInput {
  /** Carrier frequency, megahertz. */
  frequencyMHz: number;
  /** Slant range, kilometres. */
  distanceKm: number;
  /** Transmit power at the antenna, decibel watts. */
  transmitPowerDbW: number;
  /** Transmit antenna gain, dBi. */
  transmitGainDbi: number;
  /** Receive antenna gain, dBi. */
  receiveGainDbi: number;
  /** Atmospheric loss from the tables, decibels, positive. */
  atmosphericLossDb: number;
  /** Pointing loss, decibels, positive. */
  pointingLossDb?: number;
  /** Any further loss, decibels, positive. */
  otherLossDb?: number;
  /** System noise temperature, kelvin. */
  systemNoiseK: number;
  /** Bandwidth of the carrier, megahertz. */
  bandwidthMHz?: number;
}

/** The composed budget. */
export interface LinkBudget {
  /** Line items in reading order. */
  items: LinkItem[];
  /** Carrier-to-noise density, dBHz. */
  cnoDbHz: number;
  /** Noise density used, dBW per hertz. */
  noiseDensityDbwPerHz: number;
}

/** Boltzmann constant in dBW per hertz per kelvin. */
const BOLTZMANN_DBW_PER_HZ_K = -228.6;

/**
 * Compose a link budget.
 *
 * `C/N0 = EIRP - FSPL - losses + G/T - k`, where `G/T` is the receive gain over the system
 * noise temperature and `k` is Boltzmann's constant. Every term is a line item, so a
 * reader can add the column and get the answer.
 * @param input the budget terms
 * @returns the line items and the resulting C/N0
 */
export function computeLinkBudget(input: LinkBudgetInput): LinkBudget {
  if (input.systemNoiseK <= 0) {
    throw new Error('System noise temperature must be positive');
  }
  if (input.atmosphericLossDb < 0 || (input.pointingLossDb ?? 0) < 0 || (input.otherLossDb ?? 0) < 0) {
    throw new Error('Losses are given as positive decibels and subtracted by this function');
  }
  const eirpDbW = input.transmitPowerDbW + input.transmitGainDbi;
  const pathLoss = freeSpaceLossDb(input.frequencyMHz, input.distanceKm);
  const noiseDensityDbwPerHz = BOLTZMANN_DBW_PER_HZ_K + 10 * Math.log10(input.systemNoiseK);

  const items: LinkItem[] = [
    { label: 'Transmit power', db: input.transmitPowerDbW },
    { label: 'Transmit antenna gain', db: input.transmitGainDbi },
    { label: 'EIRP', db: eirpDbW, subtotal: true },
    { label: 'Free-space loss', db: -pathLoss },
    { label: 'Atmospheric loss', db: -input.atmosphericLossDb },
  ];
  if (input.pointingLossDb !== undefined) {
    items.push({ label: 'Pointing loss', db: -input.pointingLossDb });
  }
  if (input.otherLossDb !== undefined) {
    items.push({ label: 'Other losses', db: -input.otherLossDb });
  }
  items.push({ label: 'Receive antenna gain', db: input.receiveGainDbi });
  items.push({ label: 'Boltzmann constant', db: -BOLTZMANN_DBW_PER_HZ_K });
  items.push({ label: 'System noise temperature', db: -10 * Math.log10(input.systemNoiseK) });

  const carrierPowerDbW =
    eirpDbW - pathLoss - input.atmosphericLossDb - (input.pointingLossDb ?? 0) - (input.otherLossDb ?? 0) + input.receiveGainDbi;
  const cnoDbHz = combineCnoDbHz([
    { label: 'carrier', dbHz: carrierPowerDbW - noiseDensityDbwPerHz },
  ]);

  return { items, cnoDbHz, noiseDensityDbwPerHz };
}

/**
 * The sum a reader gets by adding a budget's loss and gain column.
 *
 * It exists so a test can prove the line items and the C/N0 cannot drift apart.
 * @param budget the composed budget
 * @returns the sum of every item except the noise terms
 */
export function sumGainsAndLossesDb(budget: LinkBudget): number {
  return budget.items
    .filter(
      (item) =>
        item.subtotal !== true &&
        item.label !== 'Boltzmann constant' &&
        item.label !== 'System noise temperature',
    )
    .reduce((sum, item) => sum + item.db, 0);
}
