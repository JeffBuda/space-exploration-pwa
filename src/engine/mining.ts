/**
 * Engine-owned extraction timer (pure). Mining time lives in the game state so
 * every UI (and the headless simulator) pays the same real/accelerated time:
 * `TICK` and `TIME_SKIP_CLICK` both feed `advanceMiningTime`.
 */
import { cycleDurationForRarity, getElementBySymbol } from '@/lib/game';
import type { GameState } from './gameStateMachine.types';
import { handleAdvanceMining } from './gameStateMachine.orbits';

/** Seconds one extraction cycle of `symbol` takes (rarity tier, Bible §8). */
export function miningCycleSeconds(symbol: string | null): number {
  const element = symbol ? getElementBySymbol(symbol) : undefined;
  return element ? cycleDurationForRarity(element.rarity) : 0;
}

/**
 * Accrue `seconds` toward the selected element's cycle. Each completed cycle
 * yields 1 unit (and discovers the element); surplus time carries over.
 */
export function advanceMiningTime(state: GameState, seconds: number): GameState {
  const symbol = state.miningElement;
  const element = symbol ? getElementBySymbol(symbol) : undefined;
  if (!symbol || !element || seconds <= 0) return state;
  const duration = miningCycleSeconds(symbol);
  const total = state.miningProgressSeconds + seconds;
  const cycles = Math.floor(total / duration);
  const withProgress: GameState = { ...state, miningProgressSeconds: total - cycles * duration };
  if (cycles === 0) return withProgress;
  return handleAdvanceMining(withProgress, {
    type: 'ADVANCE_MINING',
    payload: { elementSymbol: symbol, units: cycles, atomicNumber: element.atomicNumber },
  });
}
