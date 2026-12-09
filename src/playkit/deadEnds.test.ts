/**
 * Dead-end detector (GRD-033, INT-003): every state offers the player a way to act, and the
 * intents agree with the headless solver, which plays the whole game through the engine.
 */

import { describe, expect, it } from 'vitest';
import type { GameAction, GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { walk } from '@/test/autopilotWalk';
import { baseObservation } from '@/test/observation';
import { REGISTRY } from '@/test/oracles';
import { INTENT_LEDGER } from './ledger';
import { legalIntents } from './ledgerView';
import { observe as observeWith } from './observe';
import type { Observation } from './types';

const observe = (state: GameState) => observeWith(state, REGISTRY);

const HOP = { fromNodeId: 'sol', toNodeId: 'alpha', remainingSeconds: 30, energyCost: 5 };

const PHASE_FIXTURES: Readonly<Record<GamePhase, Partial<Observation>>> = {
  INSTALL_GATE: {},
  STAR_SYSTEM_HUB: {},
  SPACEPORT_WELCOME: {},
  SPACEPORT_MARKET: {},
  SPACEPORT_JOB_BOARD: {},
  IN_TRANSIT: { activeHop: HOP },
  PIRATE_ENCOUNTER: {},
  PIRATE_LOSS: {},
  ORBITING_BODY: {},
  LANDING_APPROACH: { descentRemainingSeconds: 12 },
  MINING_PROBE_LANDER: {},
  LANDED_MINING: {},
  CODEX_VICTORY: {},
};

const SEEDS = ['sol-prime-001', '53', '136'];

function argsOf(action: GameAction): Readonly<Record<string, unknown>> {
  if (action.type === 'ACCEPT_CONTRACT') return { contractId: action.payload.contract.id };
  if ('payload' in action && action.payload) return action.payload;
  return {};
}

describe('dead ends', () => {
  it.each(Object.entries(PHASE_FIXTURES))('%s offers at least one intent', (phase, extra) => {
    const gamePhase = phase as GamePhase;
    expect(legalIntents(baseObservation({ gamePhase, ...extra })).length).toBeGreaterThan(0);
  });

  it('keeps a way out of a pirate ambush whether or not a run is registered', () => {
    const ambush = baseObservation({ gamePhase: 'PIRATE_ENCOUNTER' });
    expect(legalIntents(ambush).map(({ key }) => key)).toEqual(['PIRATE_BREACH']);
    const running = { ...ambush, activeMinigame: 'SIGNAL_JAMMER' };
    expect(legalIntents(running).map(({ key }) => key)).toContain('MINIGAME_ASSIST');
  });

  it.each(SEEDS)('offers an intent at every state of the solver trail (seed %s)', (seed) => {
    let stuck: GamePhase[] = [];
    walk(
      seed,
      (state: GameState) => {
        if (legalIntents(observe(state)).length === 0) stuck = [...stuck, state.gamePhase];
      },
      1500
    );
    expect(stuck).toEqual([]);
  });
});

describe('intents agree with the solver', () => {
  it.each(SEEDS)('every solver action is a legal intent that plans it (seed %s)', (seed) => {
    const disagreements: string[] = [];
    const seen = new Set<string>();
    walk(
      seed,
      (state, { action }) => {
        const entry = INTENT_LEDGER[action.type];
        if (typeof entry === 'string') return;
        seen.add(action.type);
        const obs = observe(state);
        if (!entry.legal(obs)) disagreements.push(`${action.type} not legal in ${state.gamePhase}`);
        const planned = entry.plan(obs, argsOf(action));
        if (JSON.stringify(planned) !== JSON.stringify([action])) {
          disagreements.push(`${action.type} plans ${JSON.stringify(planned)}`);
        }
      },
      1500
    );
    expect(disagreements).toEqual([]);
    expect(seen.size).toBeGreaterThan(8);
  });
});
