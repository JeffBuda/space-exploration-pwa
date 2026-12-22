import { describe, expect, it } from 'vitest';
import { TICK_CADENCE_MS } from '@/engine/constants';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { tickCadenceMs } from '@/engine/tickCadence';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { make, NODE_A, PHASE_STATES } from '@/test/phaseStates';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { runHeadless, tickCadenceFor } from './harness';

const ALL_PHASES: readonly GamePhase[] = [
  'INSTALL_GATE',
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'SPACEPORT_BANK',
  'IN_TRANSIT',
  'PIRATE_LOSS',
  'ORBITING_BODY',
  'MINIGAME',
  'LANDED_MINING',
  'END_GAME',
];

describe('tickCadenceFor', () => {
  it.each(ALL_PHASES)('matches engine tickCadenceMs for %s', (phase) => {
    const state = PHASE_STATES[phase];
    expect(tickCadenceFor(state)).toBe(tickCadenceMs(state));
  });

  it('honours MINIGAME active traits cadence', () => {
    const base = PHASE_STATES.MINIGAME;
    const timed: GameState = {
      ...base,
      minigames: {
        ...base.minigames,
        active: base.minigames.active
          ? {
              ...base.minigames.active,
              traits: {
                cadence: 'TIMED',
                onBody: false,
                routeLocked: true,
                inTransitFamily: false,
              },
            }
          : null,
      },
    };
    expect(tickCadenceFor(timed)).toBe(TICK_CADENCE_MS.TIMED);
    expect(tickCadenceFor(timed)).toBe(tickCadenceMs(timed));
  });
});

describe('runHeadless (S4-3)', () => {
  it('fastForward matches step-by-step trace and final state identically (tick invariance)', () => {
    const program = assertAccepted(
      [
        'from pybot.state import memory',
        'def main():',
        '    n = memory.get("n", 0) + 1',
        '    memory["n"] = n',
        '    return None',
        '',
      ].join('\n')
    );
    const initialState = make({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentEnergy: 100,
      elapsedSeconds: 0,
    });
    const slow = runHeadless({
      program,
      initialState,
      reduce: (s, a) => gameReducer(s, a),
      observe: (s) => observe(s, REGISTRY),
      maxGameSeconds: 95,
      maxSteps: 500,
      fastForward: false,
      seed: 42,
    });
    const fast = runHeadless({
      program,
      initialState,
      reduce: (s, a) => gameReducer(s, a),
      observe: (s) => observe(s, REGISTRY),
      maxGameSeconds: 95,
      maxSteps: 500,
      fastForward: true,
      seed: 42,
    });
    expect(fast.trace).toEqual(slow.trace);
    expect(fast.pybot.memory).toEqual(slow.pybot.memory);
    expect(fast.state.elapsedSeconds).toBe(slow.state.elapsedSeconds);
    expect(fast.steps).toBeLessThan(slow.steps);
  });

  it('preserves exact trace across IEEE-754 whole-energy crossings', () => {
    const program = assertAccepted('def main():\n    return None\n');
    const initialState = make({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentEnergy: 95.5,
      elapsedSeconds: 0,
    });
    const slow = runHeadless({
      program,
      initialState,
      reduce: (s, a) => gameReducer(s, a),
      observe: (s) => observe(s, REGISTRY),
      maxGameSeconds: 95,
      maxSteps: 500,
      fastForward: false,
      seed: 42,
    });
    const fast = runHeadless({
      program,
      initialState,
      reduce: (s, a) => gameReducer(s, a),
      observe: (s) => observe(s, REGISTRY),
      maxGameSeconds: 95,
      maxSteps: 500,
      fastForward: true,
      seed: 42,
    });
    expect(fast.trace).toEqual(slow.trace);
    expect(Math.floor(fast.state.currentEnergy)).toBe(Math.floor(slow.state.currentEnergy));
  });

  it('fast-forwards warp arrival with identical trace once ambush flag is set', () => {
    const program = assertAccepted('def main():\n    return None\n');
    const initialState: GameState = {
      ...PHASE_STATES.IN_TRANSIT,
      currentEnergy: 100,
      ambushTriggeredThisLeg: true,
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: NODE_A,
        remainingSeconds: 15,
        totalSeconds: 15,
        energyCost: 2,
      },
      elapsedSeconds: 0,
    };
    const slow = runHeadless({
      program,
      initialState,
      reduce: (s, a) => gameReducer(s, a),
      observe: (s) => observe(s, REGISTRY),
      maxGameSeconds: 30,
      maxSteps: 500,
      fastForward: false,
    });
    const fast = runHeadless({
      program,
      initialState,
      reduce: (s, a) => gameReducer(s, a),
      observe: (s) => observe(s, REGISTRY),
      maxGameSeconds: 30,
      maxSteps: 500,
      fastForward: true,
    });
    expect(fast.trace).toEqual(slow.trace);
    expect(fast.state.gamePhase).toBe(slow.state.gamePhase);
    expect(fast.state.currentLocationId).toBe(slow.state.currentLocationId);
    expect(fast.steps).toBeLessThan(slow.steps);
  });

  it('stops cleanly on FAULT and ENDED', () => {
    const faulty = assertAccepted('def main():\n    return 1 / 0\n');
    const faultRes = runHeadless({
      program: faulty,
      initialState: make({ gamePhase: 'STAR_SYSTEM_HUB', elapsedSeconds: 0 }),
      reduce: (s, a) => gameReducer(s, a),
      observe: (s) => observe(s, REGISTRY),
    });
    expect(faultRes.stopReason).toBe('FAULT');
    expect(faultRes.pybot.fault?.kind).toBe('ZeroDivisionError');

    const noop = assertAccepted('def main():\n    return None\n');
    const endRes = runHeadless({
      program: noop,
      initialState: PHASE_STATES.END_GAME,
      reduce: (s, a) => gameReducer(s, a),
      observe: (s) => observe(s, REGISTRY),
    });
    expect(endRes.stopReason).toBe('ENDED');
  });

  it('auto-acknowledges pending minigame results when enabled', () => {
    const program = assertAccepted('def main():\n    return None\n');
    const base = PHASE_STATES.MINIGAME;
    const withPending: GameState = {
      ...base,
      minigames: {
        ...base.minigames,
        pendingResult: {
          result: { kind: 'SIGNAL_JAMMER', context: 'c', won: true, finalMode: 'WON' },
          outcome: {},
        },
      },
    };
    const res = runHeadless({
      program,
      initialState: withPending,
      reduce: (s, a) => gameReducer(s, a),
      observe: (s) => observe(s, REGISTRY),
      maxSteps: 1,
      autoAcknowledgePendingResult: true,
    });
    expect(res.state.minigames.pendingResult ?? null).toBeNull();
  });
});
