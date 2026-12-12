import type { GameState } from '@/engine/gameStateMachine.types';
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
export const UNSAFE_SYSTEM_SCORE_FACTOR = 0.7;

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

export function hintWeight(state: GameState, node: StarNode): number {
  return weightOf(undiscoveredSymbols(state, node.resourceHints));
}

export function scoreHintTarget(state: GameState, node: StarNode, energyCost: number): number {
  const factor = node.safety === 'Unsafe' ? UNSAFE_SYSTEM_SCORE_FACTOR : 1;
  return (hintWeight(state, node) * factor) / (energyCost + 1);
}
