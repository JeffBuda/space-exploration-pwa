import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { ELEMENTS } from '@/lib/elements';
import { resolvePortHubBadges } from './portHub';
import { gameReducer } from '@/game/gameReducer';

describe('resolvePortHubBadges', () => {
  it('counts every undiscovered element as a Codex target and drops discovered ones', () => {
    const fresh = createInitialGameState('hub-seed');
    expect(resolvePortHubBadges(fresh).codexCount).toBe(ELEMENTS.length);
    const found = { ...fresh, discoveredElementIds: [ELEMENTS[0].atomicNumber] };
    expect(resolvePortHubBadges(found).codexCount).toBe(ELEMENTS.length - 1);
  });

  it('counts only listings the player can see and has not accepted', () => {
    const initial = createInitialGameState('hub-seed');
    const state = {
      ...initial,
      revealedNodeIds: Object.keys(initial.universeNodes),
      scannedSystemIds: Object.keys(initial.universeNodes),
    };
    const listings = getAvailableContractsForPort(state, state.currentLocationId);
    expect(resolvePortHubBadges(state).newContractCount).toBe(listings.length);
    const first = listings.at(0);
    expect(first).toBeDefined();
    if (!first) return;
    const board = { ...state, gamePhase: 'SPACEPORT_JOB_BOARD' as const, credits: 100_000 };
    const held = gameReducer(board, {
      type: 'ACCEPT_CONTRACT',
      payload: { contract: first },
    });
    expect(resolvePortHubBadges(held).newContractCount).toBe(listings.length - 1);
  });
});
