import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import {
  BOOKKEEPING,
  arrive,
  autobotState,
  neighboursOf,
  planetOf,
  winMinigame,
  withScanned,
} from '@/test/autobotFixtures';
import { deepFreeze } from '@/test/deepFreeze';
import { changedNothing, planAutoBotStep } from './autobotStep';
import type { GameAction, GameState } from './gameStateMachine.types';

const SURVEY_LOOP: readonly GameAction['type'][] = [
  'SCAN_CURRENT_SYSTEM',
  'SELECT_BODY',
  'START_OR_ADVANCE_SCAN',
  'BACK_TO_SYSTEM',
  'PLOT_ROUTE_NODE',
  'ENGAGE_WARP',
];

const ALLOWED_GAME_ACTIONS: ReadonlySet<GameAction['type']> = new Set([
  ...SURVEY_LOOP,
  'UNDOCK_TO_ORBIT',
  'CLEAR_ROUTE',
]);

interface Played {
  readonly final: GameState;
  readonly emitted: readonly GameAction['type'][];
  readonly perStep: readonly number[];
}

/** Plays AutoBot against the real reducer, standing in for the player's minigames and the clock. */
function play(start: GameState, maxSteps = 400): Played {
  let state = start;
  const emitted: GameAction['type'][] = [];
  const perStep: number[] = [];
  for (let step = 0; step < maxSteps && state.autobot.mode === 'ACTIVE'; step += 1) {
    if (state.gamePhase === 'MINIGAME') {
      state = winMinigame(state);
    } else if (state.gamePhase === 'IN_TRANSIT') {
      state = arrive(state);
    } else {
      const actions = planAutoBotStep(deepFreeze(state), gameReducer);
      const games = actions.filter((action) => !BOOKKEEPING.has(action.type));
      perStep.push(games.length);
      emitted.push(...games.map((action) => action.type));
      state = actions.reduce(gameReducer, state);
      if (actions.length === 0) {
        state = gameReducer(state, {
          type: 'TICK',
          payload: { deltaMs: 60_000, deltaSeconds: 60 },
        });
      }
    }
  }
  return { final: state, emitted, perStep };
}

const unscannedSol = (charter: Parameters<typeof autobotState>[1] = {}): GameState =>
  autobotState({ scannedSystemIds: [] }, charter);

describe('planAutoBotStep', () => {
  it('sends nothing unless the charter is active', () => {
    for (const mode of ['IDLE', 'HOLDING', 'PAUSED', 'COMPLETED'] as const) {
      expect(planAutoBotStep(autobotState({}, { mode }), gameReducer)).toEqual([]);
    }
  });

  it('sends the game action followed by its record', () => {
    const [action, record, ...rest] = planAutoBotStep(unscannedSol(), gameReducer);
    expect(action).toEqual({ type: 'SCAN_CURRENT_SYSTEM' });
    expect(record).toEqual({
      type: 'RECORD_AUTOBOT_STEP',
      payload: { actionType: 'SCAN_CURRENT_SYSTEM', target: 'sol', reason: 'Scanning Sol' },
    });
    expect(rest).toEqual([]);
  });

  it('records the body or lane the action addressed', () => {
    const select = planAutoBotStep(autobotState(), gameReducer);
    expect(select[1]).toMatchObject({ payload: { actionType: 'SELECT_BODY', target: 'sol:p0' } });
    const [nearest] = neighboursOf(autobotState(), 'sol');
    const warp = planAutoBotStep(
      withScanned(autobotState({ activeRoute: [nearest] }), 'sol'),
      gameReducer
    );
    expect(warp[1]).toMatchObject({ payload: { actionType: 'ENGAGE_WARP', target: nearest } });
  });

  it('pauses with a diagnostic when the game would reject the action', () => {
    const refuse = (state: GameState): GameState => state;
    const [pause, ...rest] = planAutoBotStep(unscannedSol(), refuse);
    expect(rest).toEqual([]);
    expect(pause).toMatchObject({ type: 'SET_AUTOBOT_MODE', payload: { mode: 'PAUSED' } });
    const reason = pause?.type === 'SET_AUTOBOT_MODE' ? pause.payload.reason : '';
    expect(reason).toContain('SCAN_CURRENT_SYSTEM');
  });

  it('treats a copy that changed nothing as a rejection too', () => {
    const copy = (state: GameState): GameState => ({ ...state });
    expect(planAutoBotStep(unscannedSol(), copy)[0]).toMatchObject({ type: 'SET_AUTOBOT_MODE' });
  });

  it('pauses and completes through mode changes', () => {
    const pausing = autobotState({ gamePhase: 'LANDED_MINING' });
    expect(planAutoBotStep(pausing, gameReducer)).toEqual([
      {
        type: 'SET_AUTOBOT_MODE',
        payload: { mode: 'PAUSED', reason: 'Manual helm required in current phase' },
      },
    ]);
    const done = withScanned(autobotState({}, { objective: 'SCAN_LOCAL_BODIES' }), 'sol');
    expect(planAutoBotStep(done, gameReducer)[0]).toMatchObject({
      type: 'SET_AUTOBOT_MODE',
      payload: { mode: 'COMPLETED' },
    });
  });

  it('records a changed hold reason once and then stays silent', () => {
    const waiting = autobotState({ gamePhase: 'SPACEPORT_MARKET' });
    const [record, ...rest] = planAutoBotStep(waiting, gameReducer);
    expect(rest).toEqual([]);
    expect(record).toMatchObject({ type: 'RECORD_AUTOBOT_STEP', payload: { actionType: null } });
    const after = gameReducer(waiting, record);
    expect(planAutoBotStep(after, gameReducer)).toEqual([]);
  });

  it('keeps the last emitted action through a hold so a failed scan is noticed', () => {
    const scanning = gameReducer(
      autobotState({ gamePhase: 'ORBITING_BODY', selectedBodyId: 'sol:p0' }),
      {
        type: 'START_AUTOBOT_CHARTER',
        payload: { objective: 'SURVEY_SYSTEMS' },
      }
    );
    expect(scanning.autobot.mode).toBe('ACTIVE');
    const emitted = planAutoBotStep(scanning, gameReducer).reduce(gameReducer, scanning);
    expect(emitted.gamePhase).toBe('MINIGAME');
    const holding = planAutoBotStep(emitted, gameReducer).reduce(gameReducer, emitted);
    expect(holding.autobot.lastEmittedActionType).toBe('START_OR_ADVANCE_SCAN');
  });
});

describe('changedNothing', () => {
  it('compares top-level fields by identity', () => {
    const state = autobotState();
    expect(changedNothing(state, state)).toBe(true);
    expect(changedNothing(state, { ...state })).toBe(true);
    expect(changedNothing(state, { ...state, credits: state.credits - 1 })).toBe(false);
    expect(changedNothing(state, { ...state, activeRoute: [] })).toBe(false);
  });
});

describe('a whole survey against the real reducer', () => {
  const survey = (): Played => play(unscannedSol({ targetSystemCount: 2 }));

  it('runs the survey loop in the order the spec names', () => {
    expect(survey().emitted.slice(0, SURVEY_LOOP.length)).toEqual(SURVEY_LOOP);
  });

  it('surveys two systems, then completes with honest counters', () => {
    const { final } = survey();
    expect(final.autobot).toMatchObject({
      mode: 'COMPLETED',
      systemsSurveyedCount: 2,
      bodiesScannedCount: 2,
      hopsTakenCount: 1,
    });
    const [nearest] = neighboursOf(autobotState(), 'sol');
    expect(final.autobot.visitedCharterSystemIds).toEqual(['sol', nearest]);
    expect(final.scannedSystemIds).toEqual(expect.arrayContaining(['sol', nearest]));
    expect(final.currentLocationId).toBe(nearest);
  });

  it('sends at most one game action per step and never anything outside the survey toolkit', () => {
    const { emitted, perStep } = survey();
    expect(Math.max(...perStep)).toBeLessThanOrEqual(1);
    expect(emitted.every((type) => ALLOWED_GAME_ACTIONS.has(type))).toBe(true);
  });

  it('never trades, mines, lands, takes contracts, loans or buys probes', () => {
    const forbidden = new Set<GameAction['type']>([
      'EXECUTE_TRADE',
      'ACCEPT_CONTRACT',
      'COMPLETE_CONTRACT',
      'BUY_PROBE',
      'LAUNCH_PROBE',
      'APPROACH_LANDING',
      'SELECT_MINING_ELEMENT',
      'ADVANCE_MINING',
      'ENTER_MARKET',
      'ENTER_JOB_BOARD',
    ]);
    expect(survey().emitted.some((type) => forbidden.has(type))).toBe(false);
  });

  it('stops at the hop limit', () => {
    const { final } = play(unscannedSol({ targetSystemCount: 6 }), 600);
    expect(final.autobot.hopsTakenCount).toBeLessThanOrEqual(10);
    expect(['COMPLETED', 'PAUSED']).toContain(final.autobot.mode);
  });

  it('holds for energy instead of dipping into the reserve, then warps once it has regenerated', () => {
    const [nearest] = neighboursOf(autobotState(), 'sol');
    const low = withScanned(
      autobotState({ currentEnergy: 22, activeRoute: [nearest] }, {}, { minEnergyReserve: 20 }),
      'sol'
    );
    const [hold, ...rest] = planAutoBotStep(low, gameReducer);
    expect(rest).toEqual([]);
    expect(hold).toMatchObject({ type: 'RECORD_AUTOBOT_STEP', payload: { actionType: null } });
    const charged = { ...low, currentEnergy: 40 };
    expect(planAutoBotStep(charged, gameReducer)[0]).toMatchObject({ type: 'ENGAGE_WARP' });
  });

  it('survives a planets-only survey with moons around', () => {
    const bodies = { ...autobotState().universeBodies, sol: [planetOf('sol')] };
    const { final } = play(
      autobotState(
        { scannedSystemIds: [], universeBodies: bodies },
        { targetSystemCount: 1 },
        { bodyFilter: 'PLANETS_ONLY' }
      )
    );
    expect(final.autobot.mode).toBe('COMPLETED');
  });
});

describe('the d100 minigame rule against the real reducer', () => {
  const tick = (state: GameState) => {
    const actions = planAutoBotStep(deepFreeze(state), gameReducer);
    return { state: actions.reduce(gameReducer, state), actions };
  };
  const gameActionsOf = (actions: readonly GameAction[]) =>
    actions.filter((action) => !BOOKKEEPING.has(action.type));

  /** AutoBot at a body it has not scanned, one tick before it starts the scan minigame. */
  const atBody = (overrides: Partial<GameState> = {}, orders = {}): GameState =>
    autobotState(
      { gamePhase: 'ORBITING_BODY', selectedBodyId: 'sol:p0', ...overrides },
      {},
      orders
    );

  it('holds the scan for the player when the rule is off, and never rolls', () => {
    const { state, actions } = tick(tick(atBody()).state);
    expect(state.gamePhase).toBe('MINIGAME');
    expect(gameActionsOf(actions)).toEqual([]);
    expect(state.minigames.lastAssist).toBeNull();
  });

  it('takes the d100 assist once, then holds the result without acknowledging it', () => {
    const scanning = tick(atBody({}, { allowMinigameD100: true })).state;
    const rolled = tick(scanning);
    expect(gameActionsOf(rolled.actions)).toEqual([{ type: 'MINIGAME_ASSIST' }]);
    expect(rolled.state.minigames.pendingResult).not.toBeNull();
    expect(rolled.state.minigames.lastAssist).not.toBeNull();

    const held = tick(rolled.state);
    expect(gameActionsOf(held.actions)).toEqual([]);
    expect(held.state.autobot.statusReason).toContain('d100');
    expect(held.state.minigames.pendingResult).not.toBeNull();
    expect(tick(held.state).actions).toEqual([]);
  });

  it('does not roll again after a missed assist: the player decides the retry', () => {
    const tuned = atBody(
      {
        debug: {
          minigameTuning: { ORBITAL_PLANET_SCANR: { assistThresholdPercent: 100 } },
          tuned: true,
        },
      },
      { allowMinigameD100: true }
    );
    const rolled = tick(tick(tuned).state).state;
    expect(rolled.minigames.lastAssist?.succeeded).toBe(false);
    const settled = gameReducer(rolled, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
    expect(settled.gamePhase).toBe('ORBITING_BODY');

    const afterMiss = tick(settled);
    expect(gameActionsOf(afterMiss.actions)).toEqual([]);
    expect(afterMiss.state.autobot.mode).toBe('PAUSED');
    expect(afterMiss.state.autobot.statusReason).toBe(
      'The body scan did not finish: resume to try again'
    );
  });
});
