/** The periodic-table element shape shared by the engine and the library. */
export type ElementRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface PeriodicElement {
  atomicNumber: number;
  symbol: string;
  name: string;
  rarity: ElementRarity;
  extractionDuration: number; // seconds
  baselineValue: number; // Credits (integer)
}
