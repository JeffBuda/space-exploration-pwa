import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { deepFreeze } from '@/test/deepFreeze';
import { assertGameInvariants } from '@/test/stateInvariants';
import { BASE, must } from '@/test/phaseStates';
import type { GameState } from './gameStateMachine.types';

function reveal(state: GameState, systemIds: readonly string[], scan: boolean): GameState {
  const next = gameReducer(deepFreeze(state), {
    type: 'DEBUG_REVEAL',
    payload: { systemIds, scan },
  });
  assertGameInvariants(next, 'DEBUG_REVEAL');
  return next;
}

const HIDDEN = must(
  Object.keys(BASE.universeNodes).find((id) => !BASE.revealedNodeIds.includes(id)),
  'a system the ship has not seen'
);

describe('DEBUG_REVEAL', () => {
  it('puts a hidden system on the map without scanning it', () => {
    const next = reveal(BASE, [HIDDEN], false);
    expect(next.revealedNodeIds).toContain(HIDDEN);
    expect(next.scannedSystemIds).toEqual(BASE.scannedSystemIds);
    expect(next.debug.commandUsed).toBe(true);
  });

  it('scans a system, which also reveals its neighbours', () => {
    const next = reveal(BASE, [HIDDEN], true);
    expect(next.scannedSystemIds).toContain(HIDDEN);
    expect(next.revealedNodeIds.length).toBeGreaterThan(BASE.revealedNodeIds.length);
  });

  it('is a no-op for a system that is already shown or scanned', () => {
    const shown = reveal(BASE, [HIDDEN], false);
    expect(reveal(shown, [HIDDEN], false).revealedNodeIds).toEqual(shown.revealedNodeIds);
    const scanned = reveal(BASE, [HIDDEN], true);
    expect(reveal(scanned, [HIDDEN], true).scannedSystemIds).toEqual(scanned.scannedSystemIds);
  });

  it('ignores unknown ids and hostile payloads', () => {
    expect(reveal(BASE, ['no-such-system'], true).revealedNodeIds).toEqual(BASE.revealedNodeIds);
    const hostile = gameReducer(deepFreeze(BASE), {
      type: 'DEBUG_REVEAL',
      payload: { systemIds: 'sol', scan: 'yes' } as never,
    });
    expect(hostile.revealedNodeIds).toEqual(BASE.revealedNodeIds);
    const mixed = gameReducer(deepFreeze(BASE), {
      type: 'DEBUG_REVEAL',
      payload: { systemIds: [3, null, HIDDEN], scan: false } as never,
    });
    expect(mixed.revealedNodeIds).toContain(HIDDEN);
  });
});
