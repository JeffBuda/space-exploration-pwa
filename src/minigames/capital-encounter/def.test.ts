import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { capitalEncounterConfigFor } from './config';
import { CAPITAL_ENCOUNTER_BINDING } from './def';
import { CAPITAL_ENCOUNTER_MAX_STEPS } from './sim';
import { bountyOf } from './settle';

const atHub = (): GameState => ({
  ...createInitialGameState('capital-def-seed'),
  gamePhase: 'STAR_SYSTEM_HUB',
  credits: 100,
  cargo: { Fe: 3 },
});

function startedRun() {
  const started = gameReducer(atHub(), {
    type: 'START_MINIGAME',
    payload: { kind: 'CAPITAL_ENCOUNTER' },
  });
  const active = started.minigames.active;
  if (!active) throw new Error('expected an active run');
  return { started, active };
}

describe('Capital Encounter on the game reducer', () => {
  it('starts from the star system hub as a live run', () => {
    const { started, active } = startedRun();
    expect(started.gamePhase).toBe('MINIGAME');
    expect(active.kind).toBe('CAPITAL_ENCOUNTER');
  });

  it('is not offered away from the hub', () => {
    const docked: GameState = { ...atHub(), gamePhase: 'SPACEPORT_WELCOME' };
    expect(CAPITAL_ENCOUNTER_BINDING.startable?.(docked)).toBe(false);
    expect(CAPITAL_ENCOUNTER_BINDING.startable?.(atHub())).toBe(true);
  });

  it('pays the bounty, marks the kill and goes home when the oracle wins', () => {
    const { started, active } = startedRun();
    const held = gameReducer(started, {
      type: 'MINIGAME_SUBMIT',
      payload: { log: CAPITAL_ENCOUNTER_BINDING.solve(active.key, active) },
    });
    const done = gameReducer(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    const config = capitalEncounterConfigFor(active.key, active.params);
    expect(done.credits).toBe(100 + bountyOf(config));
    expect(done.milestones.capitalShipsDestroyedCount).toBe(1);
    expect(done.gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('costs half the hold when no orders ever come', () => {
    const { started } = startedRun();
    const held = gameReducer(started, {
      type: 'MINIGAME_SUBMIT',
      payload: { log: { steps: CAPITAL_ENCOUNTER_MAX_STEPS, events: [] } },
    });
    const done = gameReducer(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    expect(done.cargo).toEqual({ Fe: 2 });
    expect(done.credits).toBe(100);
    expect(done.gamePhase).toBe('STAR_SYSTEM_HUB');
  });
});
