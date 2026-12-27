/** The player's own records: the periodic table, goals and notes. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { ACHIEVEMENTS } from '../../achievements';
import { ELEMENTS } from '../../elements';
import { lookup } from '../../records';
import type { DebugRow } from '../types';
import { yn, type NounSource } from './shared';

function bodiesHolding(state: GameState): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const body of Object.values(state.universeBodies).flat()) {
    for (const symbol of body.minableElements) counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
  }
  return counts;
}

function elementRows(state: GameState): readonly DebugRow[] {
  const holding = bodiesHolding(state);
  return ELEMENTS.map((element) => ({
    id: element.symbol,
    name: element.name,
    elements: [element.symbol],
    fields: {
      z: element.atomicNumber,
      rarity: element.rarity,
      discovered: yn(state.discoveredElementIds.includes(element.atomicNumber)),
      held: lookup(state.cargo, element.symbol) ?? 0,
      bodies: holding.get(element.symbol) ?? 0,
      value: element.baselineValue,
    },
  }));
}

export const ELEMENT_TABLE: NounSource = {
  id: 'elements',
  singular: 'element',
  plural: 'elements',
  columns: ['z', 'rarity', 'discovered', 'held', 'bodies'],
  rows: elementRows,
};

export const GOALS: NounSource = {
  id: 'goals',
  singular: 'goal',
  plural: 'goals',
  columns: ['order', 'tier', 'unlocked'],
  rows: (state) =>
    ACHIEVEMENTS.map((spec) => ({
      id: spec.id,
      name: spec.title,
      fields: {
        order: spec.order,
        tier: spec.tier,
        unlocked: yn(state.unlockedAchievementIds.includes(spec.id)),
      },
      detail: [spec.goalDescription],
    })),
};

export const NOTES: NounSource = {
  id: 'notes',
  singular: 'note',
  plural: 'notes',
  columns: ['chars', 'lines', 'bot'],
  rows: (state) =>
    (state.notesDocs ?? []).map((note) => ({
      id: note.id,
      name: note.title === '' ? '(untitled)' : note.title,
      fields: {
        chars: note.body.length,
        lines: note.body === '' ? 0 : note.body.split('\n').length,
        bot: note.sourceBotId ?? 'none',
      },
      detail: note.body.split('\n'),
    })),
};
