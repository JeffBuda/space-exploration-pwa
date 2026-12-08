/**
 * Engine-owned extraction timer (pure). Mining time lives in the game state so
 * every UI (and the headless simulator) pays the same real/accelerated time:
 * `TICK` and `TIME_SKIP_CLICK` both feed `advanceMiningTime`.
 */
import { lookup } from '@/lib/records';
import { cycleDurationForRarity, getElementBySymbol } from '@/lib/game';
import type { GameState } from './gameStateMachine.types';
import { handleAdvanceMining } from './gameStateMachine.orbits';
import { TIMER_EPSILON } from './clock';

/** Seconds one extraction cycle of `symbol` takes (rarity tier, Bible §8). */
export function miningCycleSeconds(symbol: string | null): number {
  const element = symbol ? getElementBySymbol(symbol) : undefined;
  return element ? cycleDurationForRarity(element.rarity) : 0;
}

/**
 * Landing always starts extracting: when the player touches down (or loads a save
 * that is mid-landing) with no element chosen yet, default to the landed body's
 * first minable element so the cycle runs and Accelerate Extraction is live.
 * The player can still switch element at any time (SELECT_MINING_ELEMENT).
 */
export function withDefaultMiningElement(state: GameState): GameState {
  if (state.miningElement || state.gamePhase !== 'LANDED_MINING') return state;
  const body = lookup(state.universeBodies, state.currentLocationId)?.find(
    (b) => b.id === state.selectedBodyId
  );
  const first = body?.minableElements[0];
  if (!first) return state;
  return { ...state, miningElement: first, miningProgressSeconds: 0 };
}

/**
 * Accrue `seconds` toward the selected element's cycle. Each completed cycle
 * yields 1 unit (and discovers the element); surplus time carries over.
 */
export function advanceMiningTime(input: GameState, seconds: number): GameState {
  const state = withDefaultMiningElement(input);
  const symbol = state.miningElement;
  const element = symbol ? getElementBySymbol(symbol) : undefined;
  if (!symbol || !element || seconds <= 0) return state;
  const duration = miningCycleSeconds(symbol);
  const total = state.miningProgressSeconds + seconds;
  const cycles = Math.floor((total + TIMER_EPSILON) / duration);
  const withProgress: GameState = {
    ...state,
    miningProgressSeconds: Math.max(0, total - cycles * duration),
  };
  if (cycles === 0) return withProgress;
  return handleAdvanceMining(withProgress, {
    type: 'ADVANCE_MINING',
    payload: { elementSymbol: symbol, units: cycles, atomicNumber: element.atomicNumber },
  });
}
