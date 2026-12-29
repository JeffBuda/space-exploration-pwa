/** The one place an outcome changes the game: a closed list of effects, applied in order. */
import { ELEMENTS } from '@/lib/elements';
import { lookup } from '@/lib/records';
import { bumpMilestone } from '../milestoneTracker';
import { withDefaultMiningElement } from '../mining';
import { applyCreditDelta } from '../financials';
import type { GameState } from '../gameStateMachine.types';
import type { CargoGrantItem, Effect } from './outcome.types';

const changeEnergy = (state: GameState, delta: number): GameState => ({
  ...state,
  currentEnergy: Math.min(state.maxEnergy, Math.max(0, state.currentEnergy + Math.trunc(delta))),
});

/** Adds whole units per element to the hold; empty symbols and non-positive quantities grant nothing. */
function grantCargo(state: GameState, items: readonly CargoGrantItem[]): GameState {
  const cargo = items.reduce<Record<string, number>>((acc, item) => {
    const quantity = Math.trunc(item.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || item.symbol === '') return acc;
    return { ...acc, [item.symbol]: (lookup(acc, item.symbol) ?? 0) + quantity };
  }, state.cargo);
  return cargo === state.cargo ? state : { ...state, cargo };
}

/** Discovers elements by symbol, as a market buy does; unknown symbols discover nothing. */
function markDiscovered(state: GameState, symbols: readonly string[]): GameState {
  const discovered = symbols.reduce<Set<number>>((acc, symbol) => {
    const element = ELEMENTS.find((candidate) => candidate.symbol === symbol);
    return element ? new Set([...acc, element.atomicNumber]) : acc;
  }, new Set(state.discoveredElementIds));
  return discovered.size === state.discoveredElementIds.length
    ? state
    : { ...state, discoveredElementIds: [...discovered] };
}

/** Removes `percent` of every stack (at least one unit from each, all of it at 100); emptied stacks leave the hold. */
function loseCargo(state: GameState, percent: number): GameState {
  const share = Math.min(100, Math.max(0, Math.trunc(percent)));
  if (share === 0) return state;
  const cargo = Object.fromEntries(
    Object.entries(state.cargo).flatMap(([symbol, quantity]) => {
      const taken = share === 100 ? quantity : Math.max(1, Math.floor((quantity * share) / 100));
      return quantity - taken > 0 ? [[symbol, quantity - taken]] : [];
    })
  );
  return { ...state, cargo };
}

function applyEffect(state: GameState, effect: Effect): GameState {
  switch (effect.kind) {
    case 'RETURN_TO':
      return { ...state, gamePhase: effect.phase };
    case 'MILESTONE':
      return { ...state, milestones: bumpMilestone(state.milestones, effect.counter) };
    case 'ENERGY':
      return changeEnergy(state, effect.delta);
    case 'DEFAULT_MINING_ELEMENT':
      return withDefaultMiningElement(state);
    case 'MARK_BODY_SCANNED': {
      const bodyId = state.selectedBodyId;
      if (bodyId === null || state.scannedBodyIds.includes(bodyId)) return state;
      return { ...state, scannedBodyIds: [...state.scannedBodyIds, bodyId] };
    }
    case 'CREDITS': {
      const target = Math.max(0, state.credits + Math.trunc(effect.delta));
      return applyCreditDelta(state, {
        kind: 'OTHER',
        deltaCredits: target - state.credits,
        description: 'Minigame outcome',
      });
    }
    case 'CARGO_GRANT':
      return grantCargo(state, effect.items);
    case 'MARK_DISCOVERED':
      return markDiscovered(state, effect.symbols);
    case 'CARGO_LOSS':
      return loseCargo(state, effect.percent);
  }
}

/** Applies `effects` to `state` in order. Energy stays within 0 and the maximum, credits never go below 0. */
export function applyOutcome(state: GameState, effects: readonly Effect[]): GameState {
  return effects.reduce((acc, effect) => applyEffect(acc, effect), state);
}
