/**
 * Cargo Snag as an extended state machine. Modes: PLAYING, then WON (the last triplet locked) or
 * TIMED_OUT (the window closed). Integer-only, so every engine agrees.
 */
import { MINIGAME } from '@/engine/constants';
import type { MinigameSim } from '@/engine/minigames/minigame.sim.types';
import type { MinigameTransition } from '@/engine/minigames/minigame.types';
import { CARGO_SNAG } from './constants';
import type { CargoSnagConfig, CargoSnagInput, CargoSnagSimState } from './types';

/** The longest any run can take: the longest window plus the largest Scanner Surge a layout can hide. */
export const CARGO_SNAG_MAX_STEPS =
  CARGO_SNAG.TIME_LIMIT_SECONDS.MAX * MINIGAME.STEPS_PER_SECOND +
  CARGO_SNAG.SURGE_BONUS_TENTHS.MAX * (MINIGAME.STEPS_PER_SECOND / 10);

/** Encodes the chain reset as the one value past the last bay. */
const RESET_CODE = CARGO_SNAG.CARD_COUNT;

function elementAt(config: CargoSnagConfig, bay: number): number {
  const tile = config.tiles[bay];
  return tile.kind === 'ELEMENT' ? tile.elementIndex : -1;
}

function withoutMismatch(state: CargoSnagSimState): CargoSnagSimState {
  return state.mismatch.length === 0 ? state : { ...state, mismatch: [], mismatchUntilStep: 0 };
}

function flipBay(
  config: CargoSnagConfig,
  state: CargoSnagSimState,
  bay: number
): CargoSnagSimState {
  if (state.cleared.includes(bay) || state.chain.includes(bay)) return state;
  const tile = config.tiles[bay];
  if (tile.kind === 'SURGE') {
    return {
      ...state,
      cleared: [...state.cleared, bay],
      closesAtStep: state.closesAtStep + config.surgeBonusSteps,
    };
  }
  if (state.chain.length === 0) return { ...state, chain: [bay] };
  if (tile.elementIndex !== elementAt(config, state.chain[0])) {
    return {
      ...state,
      chain: [],
      mismatch: [...state.chain, bay],
      mismatchUntilStep: state.step + config.mismatchHighlightSteps,
    };
  }
  const chain = [...state.chain, bay];
  if (chain.length < CARGO_SNAG.MATCH_REQUIRED) return { ...state, chain };
  const triplets = state.triplets + 1;
  return {
    ...state,
    chain: [],
    cleared: [...state.cleared, ...chain],
    triplets,
    locked: [...state.locked, tile.elementIndex],
    mode: triplets >= config.targetTriplets ? 'WON' : state.mode,
  };
}

function applyInput(
  config: CargoSnagConfig,
  state: CargoSnagSimState,
  input: CargoSnagInput
): CargoSnagSimState {
  const base = withoutMismatch(state);
  return input.kind === 'RESET_CHAIN' ? { ...base, chain: [] } : flipBay(config, base, input.bay);
}

function stepCargoSnag(
  config: CargoSnagConfig,
  state: CargoSnagSimState,
  input: CargoSnagInput | null
): CargoSnagSimState {
  if (state.mode !== 'PLAYING') return state;
  const settled =
    state.mismatch.length > 0 && state.step >= state.mismatchUntilStep
      ? withoutMismatch(state)
      : state;
  const acted = input === null ? settled : applyInput(config, settled, input);
  const step = acted.step + 1;
  if (acted.mode === 'PLAYING' && step >= acted.closesAtStep) {
    return { ...acted, step, mode: 'TIMED_OUT' };
  }
  return { ...acted, step };
}

function initCargoSnag(config: CargoSnagConfig): CargoSnagSimState {
  return {
    mode: 'PLAYING',
    step: 0,
    closesAtStep: config.windowSteps,
    chain: [],
    cleared: [],
    mismatch: [],
    mismatchUntilStep: 0,
    triplets: 0,
    locked: [],
  };
}

const TRANSITIONS: readonly MinigameTransition[] = [
  { from: 'PLAYING', to: 'PLAYING', on: 'step' },
  { from: 'PLAYING', to: 'WON', on: 'last triplet locked' },
  { from: 'PLAYING', to: 'TIMED_OUT', on: 'window closes' },
];

function decodeCargoSnagInput(raw: readonly number[]): CargoSnagInput | null {
  if (raw.length !== 1) return null;
  const value = raw[0];
  if (!Number.isInteger(value)) return null;
  if (value === RESET_CODE) return { kind: 'RESET_CHAIN' };
  if (value >= 0 && value < CARGO_SNAG.CARD_COUNT) return { kind: 'FLIP', bay: value };
  return null;
}

export function encodeCargoSnagInput(input: CargoSnagInput): readonly number[] {
  return [input.kind === 'FLIP' ? input.bay : RESET_CODE];
}

export const CARGO_SNAG_SIM: MinigameSim<CargoSnagConfig, CargoSnagSimState, CargoSnagInput> = {
  maxSteps: CARGO_SNAG_MAX_STEPS,
  inputBudget: { maxEvents: MINIGAME.MAX_LOG_EVENTS, arity: 1 },
  transitions: TRANSITIONS,
  init: initCargoSnag,
  step: stepCargoSnag,
  isTerminal: (state) => state.mode !== 'PLAYING',
  isWin: (state) => state.mode === 'WON',
  decodeInput: decodeCargoSnagInput,
  encodeInput: encodeCargoSnagInput,
};
