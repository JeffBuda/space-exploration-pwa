import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildRevealView, nextHintLine } from './discoveryView';

const base: GameState = createInitialGameState('reveal-seed');
const found = { symbol: 'Fe', atomicNumber: 26, source: 'MINING' } as const;

describe('buildRevealView', () => {
  it('is null when nothing was just discovered', () => {
    expect(buildRevealView({ ...base, lastDiscovery: null })).toBeNull();
    expect(buildRevealView(base)).toBeNull();
  });

  it('is null for a symbol the table does not know', () => {
    const state = { ...base, lastDiscovery: { ...found, symbol: 'Zz' } };
    expect(buildRevealView(state)).toBeNull();
  });

  it('describes the element, its table position, the Codex count and its row', () => {
    const view = buildRevealView({
      ...base,
      discoveredElementIds: [25, 26],
      lastDiscovery: found,
    });
    expect(view).toMatchObject({
      element: { symbol: 'Fe' },
      period: 4,
      group: 8,
      discoveredCount: 2,
      totalCount: 118,
    });
    expect(view?.neighbours.map((n) => [n.symbol, n.discovered])).toEqual([
      ['Cr', false],
      ['Mn', true],
      ['Fe', true],
      ['Co', false],
      ['Ni', false],
    ]);
  });
});

describe('nextHintLine', () => {
  it('names an undiscovered element a revealed system hints at', () => {
    const line = nextHintLine(base);
    expect(line).toMatch(/^Next hint: [A-Z][a-z]? at .+ · \d+ EN$/);
  });

  it('is null once every hinted element is already discovered', () => {
    const everything = Array.from({ length: 118 }, (_, i) => i + 1);
    expect(nextHintLine({ ...base, discoveredElementIds: everything })).toBeNull();
  });
});
