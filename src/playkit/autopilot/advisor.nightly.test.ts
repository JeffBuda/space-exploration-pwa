import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine';
import { deepFreeze } from '@/test/deepFreeze';
import { bestHintTarget, codexStatus, knownMapOf, rankDestinations } from './advisor';
import { UNSAFE_SYSTEM_SCORE_FACTOR } from './scoring';
import { walk } from '@/test/autopilotWalk';

function hubStates(seed: string): GameState[] {
  const states: GameState[] = [];
  walk(seed, (state) => {
    if (state.gamePhase === 'STAR_SYSTEM_HUB') states.push(state);
  });
  return states;
}

describe('rankDestinations', () => {
  const states = hubStates('sol-prime-001');

  it('has hub states to rank', () => {
    expect(states.length).toBeGreaterThan(5);
  });

  it('is deterministic and leaves the state untouched', () => {
    for (const state of states) {
      const frozen = deepFreeze(structuredClone(state));
      expect(rankDestinations(frozen, 5)).toEqual(rankDestinations(frozen, 5));
    }
  });

  it('orders by score descending with the lower node id first on a tie', () => {
    for (const state of states) {
      const ranked = rankDestinations(state, 10);
      for (let i = 1; i < ranked.length; i += 1) {
        const [a, b] = [ranked[i - 1], ranked[i]];
        expect(a.score > b.score || (a.score === b.score && a.nodeId < b.nodeId)).toBe(true);
      }
    }
  });

  it('puts the same node first as the solver target and respects the limit', () => {
    for (const state of states) {
      const map = knownMapOf(state);
      expect(rankDestinations(state, 1)[0]?.nodeId ?? null).toBe(bestHintTarget(state, map));
      expect(rankDestinations(state, 2).length).toBeLessThanOrEqual(2);
    }
  });

  it('never ranks the current system or a system outside the known map', () => {
    for (const state of states) {
      const known = new Set(state.revealedNodeIds);
      for (const entry of rankDestinations(state, 50)) {
        expect(entry.nodeId).not.toBe(state.currentLocationId);
        expect(known.has(entry.nodeId)).toBe(true);
      }
    }
  });

  it('describes each destination with its path, cost, safety and new symbols', () => {
    const entry = states.flatMap((s) => rankDestinations(s, 1))[0];
    expect(entry.path.at(-1)).toBe(entry.nodeId);
    expect(entry.energyCost).toBeGreaterThan(0);
    expect(entry.newSymbols.length).toBeGreaterThan(0);
    expect(entry.score).toBeCloseTo(
      (entry.weight * (entry.safety === 'Unsafe' ? UNSAFE_SYSTEM_SCORE_FACTOR : 1)) /
        (entry.energyCost + 1)
    );
  });

  it('scales an Unsafe system down by the shared safety factor', () => {
    const state = states.find((s) => rankDestinations(s, 1).length > 0);
    expect(state).toBeDefined();
    const top = rankDestinations(state as GameState, 1)[0];
    const flipped: GameState = {
      ...(state as GameState),
      universeNodes: {
        ...(state as GameState).universeNodes,
        [top.nodeId]: {
          ...(state as GameState).universeNodes[top.nodeId],
          safety: top.safety === 'Safe' ? 'Unsafe' : 'Safe',
        },
      },
    };
    const again = rankDestinations(flipped, 50).find((e) => e.nodeId === top.nodeId);
    const ratio =
      top.safety === 'Safe' ? UNSAFE_SYSTEM_SCORE_FACTOR : 1 / UNSAFE_SYSTEM_SCORE_FACTOR;
    expect(again?.score).toBeCloseTo(top.score * ratio);
  });
});

describe('codexStatus', () => {
  it('marks every element discovered, hinted by a revealed system, or unknown', () => {
    const state = hubStates('53').at(-1) as GameState;
    const status = codexStatus(state);
    expect(Object.keys(status)).toHaveLength(118);
    const values = new Set(Object.values(status));
    expect(values.has('discovered')).toBe(true);
    expect(values.has('unknown')).toBe(true);
    const discovered = Object.entries(status).filter(([, v]) => v === 'discovered');
    expect(discovered).toHaveLength(state.discoveredElementIds.length);
  });

  it('does not reveal hints from systems that are not on the known map', () => {
    const state = hubStates('53')[0];
    const hidden = Object.values(state.universeNodes)
      .filter((n) => !state.revealedNodeIds.includes(n.id))
      .flatMap((n) => n.resourceHints);
    const revealed = state.revealedNodeIds.flatMap((id) => state.universeNodes[id].resourceHints);
    const onlyHidden = hidden.filter((symbol) => !revealed.includes(symbol));
    expect(onlyHidden.length).toBeGreaterThan(0);
    const status = codexStatus(state);
    const hintedCount = Object.values(status).filter((v) => v === 'hinted').length;
    expect(hintedCount).toBeLessThanOrEqual(new Set(revealed).size);
  });
});
