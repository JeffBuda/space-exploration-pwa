import { describe, expect, it } from 'vitest';
import { registryOf } from './engineEnv';
import { createGameReducer, createInitialGameState } from './gameStateMachine';
import type { MinigameBinding } from './minigames/bind';
import { MINIGAME_DEFS } from '@/minigames';
import { SIGNAL_JAMMER_BINDING } from '@/minigames/signal-jammer/def';

/** A second game on the Jammer's trigger, so a pick has something to choose between. */
const RIVAL: MinigameBinding = {
  ...MINIGAME_DEFS.MINING_PROBE_LANDER,
  triggers: ['LANE_AMBUSH'],
};
const SHARED = registryOf({ SIGNAL_JAMMER: SIGNAL_JAMMER_BINDING, MINING_PROBE_LANDER: RIVAL });

describe('registry triggers and phases', () => {
  it('answers a trigger with the one game that lists it', () => {
    const registry = registryOf(MINIGAME_DEFS);
    expect(registry.forTrigger('LANE_AMBUSH', 'k')?.kind).toBe('SIGNAL_JAMMER');
    expect(registry.forTrigger('BODY_LANDING', 'k')?.kind).toBe('MINING_PROBE_LANDER');
  });

  it('answers nothing for a trigger no game lists, and for an empty registry', () => {
    expect(registryOf({}).forTrigger('LANE_AMBUSH', 'k')).toBeUndefined();
    const lander = registryOf({ MINING_PROBE_LANDER: MINIGAME_DEFS.MINING_PROBE_LANDER });
    expect(lander.forTrigger('LANE_AMBUSH', 'k')).toBeUndefined();
  });

  it('picks among games on one trigger by the key, the same way every time', () => {
    const picks = Array.from({ length: 40 }, (_, i) =>
      SHARED.forTrigger('LANE_AMBUSH', `key-${i}`)
    );
    const again = Array.from({ length: 40 }, (_, i) =>
      SHARED.forTrigger('LANE_AMBUSH', `key-${i}`)
    );
    expect(picks.map((pick) => pick?.kind)).toEqual(again.map((pick) => pick?.kind));
    expect(new Set(picks.map((pick) => pick?.kind))).toEqual(
      new Set(['SIGNAL_JAMMER', 'MINING_PROBE_LANDER'])
    );
  });
});

describe('the engine names triggers, not games', () => {
  const state = {
    ...createInitialGameState('trigger-seed'),
    gamePhase: 'IN_TRANSIT' as const,
    activeHop: { fromNodeId: 'alpha', toNodeId: 'beta', remainingSeconds: 60, energyCost: 5 },
  };

  it('starts whichever game the registry names for an ambush', () => {
    const reduce = createGameReducer({ minigames: SHARED });
    const entered = reduce(state, { type: 'TRIGGER_PIRATE_AMBUSH' });
    const named = SHARED.forTrigger('LANE_AMBUSH', 'trigger-seed::LANE_AMBUSH::alpha>beta');
    expect(entered.minigames.active?.kind).toBe(named?.kind);
    expect(reduce(state, { type: 'TRIGGER_PIRATE_AMBUSH' })).toEqual(entered);
  });
});
