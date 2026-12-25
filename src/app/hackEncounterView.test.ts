import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { HACK_BREACH_COST_CREDITS } from '@/engine/hackBreach';
import { seededTestBot } from '@/test/hackBotFixtures';
import { buildHackBotTile } from './hackEncounterView';

function stateWithFreighterAtSol(credits: number): GameState {
  const bot = seededTestBot({
    homePortId: 'sol',
    nodeId: 'sol',
    route: ['sol', 'alpha-ring-port'],
  });
  return {
    ...createInitialGameState('encounter-seed'),
    currentLocationId: 'sol',
    credits,
    hackBots: [bot],
  };
}

describe('buildHackBotTile', () => {
  it('offers the unhacked freighter docked at the ship with the breach cost and affordability', () => {
    const tile = buildHackBotTile(stateWithFreighterAtSol(HACK_BREACH_COST_CREDITS), vi.fn());
    expect(tile).toMatchObject({
      botName: 'Freighter Bot',
      costCredits: HACK_BREACH_COST_CREDITS,
      affordable: true,
      retry: false,
    });
  });

  it('marks the breach unaffordable below the cost', () => {
    const tile = buildHackBotTile(stateWithFreighterAtSol(HACK_BREACH_COST_CREDITS - 1), vi.fn());
    expect(tile?.affordable).toBe(false);
  });

  it('offers nothing when no unhacked freighter is docked here', () => {
    const state = stateWithFreighterAtSol(HACK_BREACH_COST_CREDITS);
    const hacked = {
      ...state,
      hackBots: (state.hackBots ?? []).map((bot) => ({ ...bot, hijacked: true })),
    };
    expect(buildHackBotTile(hacked, vi.fn())).toBeUndefined();
  });

  it('dispatches the breach for the freighter', () => {
    const dispatch = vi.fn();
    buildHackBotTile(stateWithFreighterAtSol(HACK_BREACH_COST_CREDITS), dispatch)?.onBreach();
    expect(dispatch).toHaveBeenCalledWith({ type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } });
  });
});
