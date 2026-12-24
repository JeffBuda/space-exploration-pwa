import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { createSeededHackBot } from '@/engine/hackBotTemplates';
import { HACK_BREACH_COST_CREDITS } from '@/engine/hackBreach';
import { buildHackEncounterProps } from './hackEncounterView';

function stateWithFreighterAtSol(credits: number): GameState {
  const bot = createSeededHackBot({
    id: 'bot-1',
    name: 'Freighter Bot 1',
    archetype: 'arbitrage',
    route: ['sol', 'alpha-ring-port'],
    phaseSeconds: 0,
    homePortId: 'sol',
    awayPortId: 'alpha-ring-port',
    symbol: 'ORE',
    dummyAccountLabel: 'ACCT-ABC-904',
    batchQty: 5,
  });
  return {
    ...createInitialGameState('encounter-seed'),
    currentLocationId: 'sol',
    credits,
    hackBots: [bot],
  };
}

describe('buildHackEncounterProps', () => {
  it('offers the freighters docked at the ship with the breach cost and affordability', () => {
    const props = buildHackEncounterProps(
      stateWithFreighterAtSol(HACK_BREACH_COST_CREDITS),
      vi.fn()
    );
    expect(props.bots.map((bot) => bot.id)).toEqual(['bot-1']);
    expect(props.breach).toEqual({ costCredits: HACK_BREACH_COST_CREDITS, affordable: true });
  });

  it('marks the breach unaffordable below the cost', () => {
    const props = buildHackEncounterProps(
      stateWithFreighterAtSol(HACK_BREACH_COST_CREDITS - 1),
      vi.fn()
    );
    expect(props.breach.affordable).toBe(false);
  });

  it('dispatches the breach for the chosen freighter', () => {
    const dispatch = vi.fn();
    buildHackEncounterProps(stateWithFreighterAtSol(HACK_BREACH_COST_CREDITS), dispatch).onBreach(
      'bot-1'
    );
    expect(dispatch).toHaveBeenCalledWith({ type: 'HACK_BOT_BREACH', payload: { botId: 'bot-1' } });
  });
});
