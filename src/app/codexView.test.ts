import { describe, expect, it } from 'vitest';
import { hintedElementIds } from '@/app/codexView';
import { createInitialGameState } from '@/engine/gameStateMachine';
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
