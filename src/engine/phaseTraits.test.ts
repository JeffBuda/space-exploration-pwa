/** Characterization: the traits table says what the five hand-kept phase sets said before it. */
import { describe, expect, it } from 'vitest';
import { createInitialGameState } from './gameStateMachine';
import type { GamePhase, GameState } from './gameStateMachine.types';
import { traitsOf, traitsOfPhaseId } from './phaseTraits';
import { tickCadenceMs } from './tickCadence';
import { TICK_CADENCE_MS } from './constants';
import { gameReducer } from '@/game/gameReducer';
import { MINIGAME_DEFS } from '@/minigames';

const LEGACY_BODY = ['ORBITING_BODY', 'LANDING_APPROACH', 'LANDED_MINING'];
// IN_TRANSIT is deliberately not route-locked: planned stops stay editable underway, and the
// engine protects the leg in flight instead.
const LEGACY_ROUTE_LOCKED = ['INSTALL_GATE', 'PIRATE_LOSS', 'CODEX_VICTORY'];
const LEGACY_TRAVEL = ['IN_TRANSIT', 'PIRATE_LOSS'];
const LEGACY_TIMED = ['IN_TRANSIT', 'ORBITING_BODY', 'LANDING_APPROACH', 'LANDED_MINING'];

const LEGACY_PHASES: readonly Exclude<GamePhase, 'MINIGAME'>[] = [
  'INSTALL_GATE',
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'IN_TRANSIT',
  'PIRATE_LOSS',
  'ORBITING_BODY',
  'LANDING_APPROACH',
  'LANDED_MINING',
  'CODEX_VICTORY',
];

const stateIn = (gamePhase: GamePhase): GameState => ({
  ...createInitialGameState('traits-seed'),
  gamePhase,
});

describe.each(LEGACY_PHASES)('traits of %s', (phase) => {
  const traits = traitsOf(stateIn(phase));

  it('matches the old body, route-lock and travel sets', () => {
    expect(traits.onBody).toBe(LEGACY_BODY.includes(phase));
    expect(traits.routeLocked).toBe(LEGACY_ROUTE_LOCKED.includes(phase));
    expect(traits.inTransitFamily).toBe(LEGACY_TRAVEL.includes(phase));
  });

  it('matches the old tick cadence', () => {
    expect(traits.cadence).toBe(LEGACY_TIMED.includes(phase) ? 'TIMED' : 'IDLE');
    const settled = { ...stateIn(phase), scanRemainingSeconds: 5 };
    expect(tickCadenceMs(settled)).toBe(TICK_CADENCE_MS[traits.cadence]);
  });

  it('is found by id as well', () => {
    expect(traitsOfPhaseId(phase)).toEqual(traits);
  });
});

describe('traits of the MINIGAME phase', () => {
  const jammer = MINIGAME_DEFS.SIGNAL_JAMMER;
  const withRun = (traits = jammer.traits): GameState => ({
    ...stateIn('MINIGAME'),
    minigames: {
      attempts: {},
      lastAssist: null,
      active: { kind: 'SIGNAL_JAMMER', key: 'k', attempt: 1, traits },
    },
  });

  it('reads the traits the active run carries from its def', () => {
    expect(traitsOf(withRun())).toEqual(jammer.traits);
    const lander = MINIGAME_DEFS.MINING_PROBE_LANDER.traits;
    expect(traitsOf(withRun(lander))).toEqual(lander);
  });

  it('locks the route and has no body or clock when no run is behind the screen', () => {
    expect(traitsOf(stateIn('MINIGAME'))).toEqual({
      cadence: 'IDLE',
      onBody: false,
      routeLocked: true,
      inTransitFamily: false,
    });
  });

  it('is not a fixed phase by id', () => {
    expect(traitsOfPhaseId('MINIGAME')).toBeUndefined();
    expect(traitsOfPhaseId('constructor')).toBeUndefined();
  });

  it('is copied into the run when a game starts', () => {
    const flying = {
      ...stateIn('IN_TRANSIT'),
      activeHop: { fromNodeId: 'alpha', toNodeId: 'beta', remainingSeconds: 60, energyCost: 5 },
    };
    const ambushed = gameReducer(flying, { type: 'TRIGGER_PIRATE_AMBUSH' });
    expect(ambushed.minigames.active?.traits).toEqual(jammer.traits);
    expect(ambushed.gamePhase).toBe('MINIGAME');
    expect(traitsOf(ambushed)).toEqual({
      cadence: 'IDLE',
      onBody: false,
      routeLocked: true,
      inTransitFamily: true,
    });
  });
});
