import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { knownMapOf } from '@/playkit/autopilot/advisor';
import { walk } from '@/test/autopilotWalk';
import { buildMapNodeTags } from './mapNodeView';

function hubStates(seed: string): GameState[] {
  const states: GameState[] = [];
  walk(seed, (state) => {
    if (state.gamePhase === 'STAR_SYSTEM_HUB') states.push(state);
  });
  return states;
}

describe('buildMapNodeTags', () => {
  const states = hubStates('sol-prime-001');

  it('tags only known systems and never the system the ship is parked at', () => {
    for (const state of states) {
      const { nodes } = knownMapOf(state);
      const tags = buildMapNodeTags(state, nodes);
      expect(Object.keys(tags).every((id) => id in nodes)).toBe(true);
      expect(tags[state.currentLocationId]?.tone).not.toBe('unscanned');
    }
  });

  it('marks a system with undiscovered elements ★ and uses PORT or unscanned otherwise', () => {
    const tags = states.flatMap((state) =>
      Object.values(buildMapNodeTags(state, knownMapOf(state).nodes))
    );
    expect(tags.some((tag) => tag.tone === 'codex')).toBe(true);
    for (const tag of tags) {
      expect(['codex', 'port', 'unscanned']).toContain(tag.tone);
      if (tag.tone === 'codex') expect(tag.text.startsWith('★ ')).toBe(true);
    }
  });

  it('offers the origin a tag again while the ship is flying away from it', () => {
    const state = states.find((s) => s.universeNodes[s.currentLocationId].hasSpaceport);
    if (!state) return;
    const { nodes } = knownMapOf(state);
    const parked = buildMapNodeTags(state, nodes)[state.currentLocationId];
    const flying = {
      ...state,
      activeHop: { fromNodeId: state.currentLocationId, toNodeId: 'x', secondsRemaining: 5 },
    } as unknown as GameState;
    expect(buildMapNodeTags(flying, nodes)[state.currentLocationId]).toEqual(parked);
  });
});
