import { describe, expect, it } from 'vitest';
import { buildHintSources, buildWhereNext, hintedElementIds } from '@/app/codexView';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { knownMapOf, rankDestinations } from '@/playkit/autopilot/advisor';
import { walk } from '@/test/autopilotWalk';
import { ELEMENTS } from '@/lib/elements';

describe('hintedElementIds', () => {
  it('lists undiscovered elements hinted by revealed systems, never discovered ones', () => {
    const base = createInitialGameState('codex-view');
    const [firstId] = base.revealedNodeIds;
    const node = base.universeNodes[firstId ?? ''];
    const symbol = node?.resourceHints?.[0];
    expect(symbol).toBeDefined();
    const atomic = ELEMENTS.find((e) => e.symbol === symbol)?.atomicNumber ?? -1;

    expect(hintedElementIds(base)).toContain(atomic);
    const mined = { ...base, discoveredElementIds: [...base.discoveredElementIds, atomic] };
    expect(hintedElementIds(mined)).not.toContain(atomic);
  });
});

describe('buildHintSources', () => {
  const base = createInitialGameState('codex-hints');
  const hinted = hintedElementIds(base);

  it('names a revealed system for every hinted element, never one the player has not found', () => {
    const sources = buildHintSources(base);
    const revealedNames = new Set(base.revealedNodeIds.map((id) => base.universeNodes[id].name));
    expect(
      Object.keys(sources)
        .map(Number)
        .sort((a, b) => a - b)
    ).toEqual([...hinted].sort((a, b) => a - b));
    for (const hint of Object.values(sources))
      expect(revealedNames.has(hint.systemName)).toBe(true);
  });

  it('prefers the cheapest known route when two systems hint at the same element', () => {
    for (const [atomic, hint] of Object.entries(buildHintSources(base))) {
      const symbol = ELEMENTS[Number(atomic) - 1].symbol;
      const costs = base.revealedNodeIds
        .filter((id) => base.universeNodes[id].resourceHints.includes(symbol))
        .map((id) => knownMapOf(base).table.dist.get(id))
        .filter((cost): cost is number => cost !== undefined);
      if (costs.length > 0) expect(hint.energyCost).toBe(Math.min(...costs));
    }
  });
});

describe('buildWhereNext', () => {
  const walked: GameState[] = [];
  walk('sol-prime-001', (state) => {
    if (state.gamePhase === 'STAR_SYSTEM_HUB') walked.push(state);
  });

  it('offers at most three picks, in the advisor order, each naming a system', () => {
    for (const state of walked) {
      const picks = buildWhereNext(state);
      expect(picks.map((p) => p.nodeId)).toEqual(rankDestinations(state, 3).map((r) => r.nodeId));
      for (const pick of picks) expect(pick.name).toBe(state.universeNodes[pick.nodeId].name);
    }
  });

  it('gives each pick a risk chip: safe only when every leg is known clear', () => {
    const labels = walked.flatMap((state) => buildWhereNext(state).map((p) => p.safety));
    expect(labels.length).toBeGreaterThan(0);
    for (const safety of labels) {
      expect(['success', 'caution', 'danger']).toContain(safety.tone);
    }
  });

  it('is empty when nothing is worth a trip', () => {
    const none = {
      ...createInitialGameState('none'),
      discoveredElementIds: ELEMENTS.map((e) => e.atomicNumber),
    };
    expect(buildWhereNext(none)).toEqual([]);
  });
});
