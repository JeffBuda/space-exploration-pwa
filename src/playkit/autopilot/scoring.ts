import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import type { StarNode } from '@/engine/mapTypes';
import { ELEMENTS, type ElementRarity, type PeriodicElement } from '@/lib/elements';

export const RARITY_WEIGHT: Readonly<Record<ElementRarity, number>> = {
  common: 1,
  uncommon: 2,
  rare: 4,
  epic: 8,
  legendary: 16,
};
export const HIGH_TIER: ReadonlySet<ElementRarity> = new Set(['rare', 'epic', 'legendary']);
/** What a body not yet scanned is worth to survey: one common element. */
export const UNSCANNED_BODY_WEIGHT = 1;

const ELEMENT_BY_SYMBOL: ReadonlyMap<string, PeriodicElement> = new Map(
  ELEMENTS.map((e) => [e.symbol, e])
);

export function elementOf(symbol: string): PeriodicElement {
  const element = ELEMENT_BY_SYMBOL.get(symbol);
  if (!element) throw new Error(`Unknown element symbol "${symbol}"`);
  return element;
}

export function undiscoveredSymbols(state: GameState, symbols: readonly string[]): string[] {
  const have = new Set(state.discoveredElementIds);
  return symbols.filter((symbol) => !have.has(elementOf(symbol).atomicNumber));
}

export function missingElements(state: GameState): PeriodicElement[] {
  const have = new Set(state.discoveredElementIds);
  return ELEMENTS.filter((e) => !have.has(e.atomicNumber));
}

export function weightOf(symbols: readonly string[]): number {
  return symbols.reduce((sum, symbol) => sum + RARITY_WEIGHT[elementOf(symbol).rarity], 0);
}

/** An unscanned body is worth a scan while the Codex is incomplete; a scanned one is worth the undiscovered elements it holds. */
export function bodyWorth(state: GameState, body: CelestialBody): number {
  if (!state.scannedBodyIds.includes(body.id)) {
    return state.discoveredElementIds.length < ELEMENTS.length ? UNSCANNED_BODY_WEIGHT : 0;
  }
  return weightOf(undiscoveredSymbols(state, body.minableElements));
}

/** What a scanned system's bodies still offer; an unscanned system's bodies are unknown, so it offers nothing. */
export function surveyWeight(state: GameState, node: StarNode): number {
  if (!state.scannedSystemIds.includes(node.id)) return 0;
  return (state.universeBodies[node.id] ?? []).reduce(
    (sum, body) => sum + bodyWorth(state, body),
    0
  );
}

export function scoreSurveyTarget(state: GameState, node: StarNode, energyCost: number): number {
  return surveyWeight(state, node) / (energyCost + 1);
}
