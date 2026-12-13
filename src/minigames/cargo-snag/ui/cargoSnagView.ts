/** What Cargo Snag draws: pure functions of the layout and the sim state. */
import type { StatusTone } from '@/components/elements/StatusBadge';
import { MINIGAME } from '@/engine/constants';
import { CARGO_SNAG } from '../constants';
import type { CargoSnagConfig, CargoSnagRarity, CargoSnagSimState } from '../types';

export type CargoSnagBayTone = 'HIDDEN' | 'CHAIN' | 'CLEARED' | 'MISMATCH';

export interface CargoSnagBayView {
  readonly bay: number;
  readonly tone: CargoSnagBayTone;
  readonly face: string;
  readonly ariaLabel: string;
  readonly disabled: boolean;
}

const SURGE_SECONDS = CARGO_SNAG.SURGE_BONUS_STEPS / MINIGAME.STEPS_PER_SECOND;

const RARITY_TONE: Record<CargoSnagRarity, StatusTone> = {
  COMMON: 'neutral',
  UNCOMMON: 'success',
  RARE: 'action',
  EXOTIC: 'caution',
  SUPERHEAVY: 'danger',
};

function rarityLabel(rarity: CargoSnagRarity): string {
  return `${rarity.charAt(0)}${rarity.slice(1).toLowerCase()}`;
}

function bayTone(state: CargoSnagSimState, bay: number): CargoSnagBayTone {
  if (state.cleared.includes(bay)) return 'CLEARED';
  if (state.mismatch.includes(bay)) return 'MISMATCH';
  if (state.chain.includes(bay)) return 'CHAIN';
  return 'HIDDEN';
}

export function bayView(
  config: CargoSnagConfig,
  state: CargoSnagSimState,
  bay: number
): CargoSnagBayView {
  const tone = bayTone(state, bay);
  const tile = config.tiles[bay];
  const number = String(bay + 1).padStart(2, '0');
  const disabled = state.mode !== 'PLAYING' || tone === 'CHAIN' || tone === 'CLEARED';
  if (tone === 'HIDDEN') {
    return { bay, tone, face: number, ariaLabel: `Hidden bay ${number}`, disabled };
  }
  if (tile.kind === 'SURGE') {
    return {
      bay,
      tone,
      face: `+${String(SURGE_SECONDS)}s`,
      ariaLabel: `Scanner Surge, adds ${String(SURGE_SECONDS)} seconds`,
      disabled,
    };
  }
  const element = config.elements[tile.elementIndex];
  return {
    bay,
    tone,
    face: element.symbol,
    ariaLabel: `${element.name}, ${rarityLabel(element.rarity)}`,
    disabled,
  };
}

export function chainSummary(
  config: CargoSnagConfig,
  state: CargoSnagSimState
): { readonly label: string; readonly tone: StatusTone } | null {
  if (state.chain.length === 0) return null;
  const tile = config.tiles[state.chain[0]];
  if (tile.kind !== 'ELEMENT') return null;
  const element = config.elements[tile.elementIndex];
  const found = `${String(state.chain.length)} of ${String(CARGO_SNAG.MATCH_REQUIRED)}`;
  return {
    label: `${element.symbol} · ${found} · ${rarityLabel(element.rarity)}`,
    tone: RARITY_TONE[element.rarity],
  };
}

export function secondsLeft(state: CargoSnagSimState): number {
  return Math.max(0, Math.ceil((state.closesAtStep - state.step) / MINIGAME.STEPS_PER_SECOND));
}

const isIntegerIndex = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value);

/** Element names locked in a held final state, when it carries them (a played run only). */
export function lockedElementNames(
  finalState: unknown,
  config: CargoSnagConfig
): readonly string[] | undefined {
  if (typeof finalState !== 'object' || finalState === null || !('locked' in finalState)) {
    return undefined;
  }
  const { locked } = finalState;
  if (!Array.isArray(locked) || !locked.every(isIntegerIndex)) return undefined;
  return locked.flatMap((index) => {
    const element = config.elements.at(index);
    return element ? [element.name] : [];
  });
}

/** The Results line for a played Cargo Snag run: the elements it locked. */
export function cargoSnagSummaryLines(
  finalState: unknown,
  config: CargoSnagConfig
): readonly string[] {
  const names = lockedElementNames(finalState, config);
  if (names === undefined) return [];
  return [`Elements locked: ${names.length > 0 ? names.join(', ') : 'none'}.`];
}
