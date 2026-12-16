import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { autobotState, neighboursOf, withScanned } from '@/test/autobotFixtures';
import { deepFreeze } from '@/test/deepFreeze';
import { AUTOBOT_LIMITS, DEFAULT_AUTOBOT_ORDERS, INITIAL_AUTOBOT_CHARTER } from './autobotCharter';
import { createInitialGameState } from './gameStateMachine';
import type { AutoBotMode, GameAction, GameState } from './gameStateMachine.types';

const run = (state: GameState, action: GameAction): GameState =>
  gameReducer(deepFreeze(state), action);

const idle = (overrides: Partial<GameState> = {}): GameState =>
  autobotState(overrides, { ...INITIAL_AUTOBOT_CHARTER, mode: 'IDLE' });

const start = (
  state: GameState,
  payload: Extract<GameAction, { type: 'START_AUTOBOT_CHARTER' }>['payload']
) => run(state, { type: 'START_AUTOBOT_CHARTER', payload });

const setMode = (state: GameState, mode: AutoBotMode, reason = 'because'): GameState =>
  run(state, { type: 'SET_AUTOBOT_MODE', payload: { mode, reason } });

describe('START_AUTOBOT_CHARTER', () => {
  it('starts an active survey of the default size with zeroed counters', () => {
    const next = start(idle(), { objective: 'SURVEY_SYSTEMS' });
    expect(next.autobot).toMatchObject({
      id: 'autobot-1',
      mode: 'ACTIVE',
      objective: 'SURVEY_SYSTEMS',
      targetSystemCount: 3,
      systemsSurveyedCount: 0,
      bodiesScannedCount: 0,
      hopsTakenCount: 0,
      visitedCharterSystemIds: [],
      statusReason: 'Charter started: Survey systems',
    });
    expect(next.autobot.lastEmittedActionType).toBeUndefined();
  });

  it('numbers each new charter after the last, replacing one that is running', () => {
    const first = start(idle(), { objective: 'SURVEY_SYSTEMS' });
    const second = start(first, { objective: 'SCAN_CURRENT_SYSTEM' });
    expect(second.autobot.id).toBe('autobot-2');
    expect(second.autobot.objective).toBe('SCAN_CURRENT_SYSTEM');
  });

  it('clamps the system count to what a run can hold', () => {
    expect(
      start(idle(), { objective: 'SURVEY_SYSTEMS', targetSystemCount: 0 }).autobot.targetSystemCount
    ).toBe(1);
    expect(
      start(idle(), { objective: 'SURVEY_SYSTEMS', targetSystemCount: 999 }).autobot
        .targetSystemCount
    ).toBe(AUTOBOT_LIMITS.maxTargetSystems);
    expect(
      start(idle(), { objective: 'SURVEY_SYSTEMS', targetSystemCount: 4.9 }).autobot
        .targetSystemCount
    ).toBe(4);
  });

  it('needs a revealed target for a route charter and ignores a target for the others', () => {
    const state = idle();
    const [revealed] = neighboursOf(state, 'sol');
    const route = start(state, { objective: 'ROUTE_AND_SCAN', targetSystemId: revealed });
    expect(route.autobot).toMatchObject({ mode: 'ACTIVE', targetSystemId: revealed });
    expect(start(state, { objective: 'ROUTE_AND_SCAN' })).toBe(state);
    expect(start(state, { objective: 'ROUTE_AND_SCAN', targetSystemId: 'nowhere' })).toBe(state);
    const hidden =
      Object.keys(state.universeNodes).find((id) => !state.revealedNodeIds.includes(id)) ??
      'unrevealed';
    expect(start(state, { objective: 'ROUTE_AND_SCAN', targetSystemId: hidden })).toBe(state);
    const scan = start(state, { objective: 'SCAN_CURRENT_SYSTEM', targetSystemId: revealed });
    expect(scan.autobot.targetSystemId).toBeUndefined();
  });

  it('needs a run: not on the install screen or after the game ended', () => {
    for (const gamePhase of ['INSTALL_GATE', 'END_GAME'] as const) {
      const state = idle({ gamePhase });
      expect(start(state, { objective: 'SURVEY_SYSTEMS' })).toBe(state);
    }
  });

  it('keeps the standing orders and lets the launch override some', () => {
    const state = gameReducer(idle(), {
      type: 'UPDATE_AUTOBOT_ORDERS',
      payload: { stopOnSafeBody: true },
    });
    const next = start(state, { objective: 'SURVEY_SYSTEMS', orders: { minEnergyReserve: 33 } });
    expect(next.autobot.orders).toEqual({
      ...DEFAULT_AUTOBOT_ORDERS,
      stopOnSafeBody: true,
      minEnergyReserve: 33,
    });
  });
});

describe('UPDATE_AUTOBOT_ORDERS', () => {
  const update = (
    state: GameState,
    payload: Extract<GameAction, { type: 'UPDATE_AUTOBOT_ORDERS' }>['payload']
  ) => run(state, { type: 'UPDATE_AUTOBOT_ORDERS', payload });

  it('changes the orders even while idle', () => {
    expect(update(idle(), { minEnergyReserve: 25 }).autobot.orders.minEnergyReserve).toBe(25);
  });

  it('returns the same state when nothing changes', () => {
    const state = idle();
    expect(update(state, {})).toBe(state);
    expect(update(state, { minEnergyReserve: DEFAULT_AUTOBOT_ORDERS.minEnergyReserve })).toBe(
      state
    );
  });

  it('clamps the reserve to the tank and the hop limit to a sane range', () => {
    const state = idle();
    expect(update(state, { minEnergyReserve: -5 }).autobot.orders.minEnergyReserve).toBe(0);
    expect(update(state, { minEnergyReserve: 500 }).autobot.orders.minEnergyReserve).toBe(
      state.maxEnergy
    );
    expect(update(state, { maxHops: 0 }).autobot.orders.maxHops).toBe(1);
    expect(update(state, { maxHops: 1e9 }).autobot.orders.maxHops).toBe(AUTOBOT_LIMITS.maxHops);
    expect(update(state, { minEnergyReserve: Number.NaN }).autobot.orders.minEnergyReserve).toBe(0);
  });

  it('sets every rule', () => {
    const next = update(idle(), {
      scanSystems: false,
      scanBodies: false,
      bodyFilter: 'PLANETS_ONLY',
      stopOnSafeBody: true,
      stopOnUnsafeBody: true,
    });
    expect(next.autobot.orders).toMatchObject({
      scanSystems: false,
      scanBodies: false,
      bodyFilter: 'PLANETS_ONLY',
      stopOnSafeBody: true,
      stopOnUnsafeBody: true,
    });
  });

  it('is still allowed after bankruptcy, so the player can inspect and stop', () => {
    const broke = idle({
      gamePhase: 'END_GAME',
      endGameOutcome: {
        outcome: 'BANKRUPTCY',
        reason: 'BANKRUPTCY',
        headline: 'h',
        narrative: 'n',
      },
    });
    expect(update(broke, { minEnergyReserve: 7 }).autobot.orders.minEnergyReserve).toBe(7);
  });
});

describe('SET_AUTOBOT_MODE', () => {
  const MODES: readonly AutoBotMode[] = ['IDLE', 'ACTIVE', 'HOLDING', 'PAUSED', 'COMPLETED'];
  const ALLOWED: Readonly<Record<AutoBotMode, readonly AutoBotMode[]>> = {
    ACTIVE: ['IDLE', 'HOLDING', 'PAUSED', 'COMPLETED'],
    HOLDING: ['IDLE', 'ACTIVE', 'PAUSED'],
    PAUSED: ['IDLE', 'ACTIVE'],
    COMPLETED: ['IDLE'],
    IDLE: [],
  };

  it.each(MODES)('from %s allows exactly the documented moves', (from) => {
    const state = autobotState({}, { mode: from });
    for (const to of MODES) {
      const next = setMode(state, to);
      const moved = ALLOWED[from].includes(to);
      expect(next === state, `${from} → ${to}`).toBe(!moved);
    }
  });

  it('records the reason on every allowed change', () => {
    expect(setMode(autobotState(), 'PAUSED', '  Low   fuel \n').autobot.statusReason).toBe(
      'Low fuel'
    );
    expect(setMode(autobotState(), 'HOLDING', 'x'.repeat(500)).autobot.statusReason).toHaveLength(
      160
    );
  });

  it('stopping clears the charter but keeps the standing orders and the numbering', () => {
    const running = autobotState(
      {},
      {
        id: 'autobot-4',
        systemsSurveyedCount: 2,
        hopsTakenCount: 3,
        visitedCharterSystemIds: ['sol'],
      },
      { minEnergyReserve: 44 }
    );
    expect(setMode(running, 'IDLE', 'Stopped').autobot).toEqual({
      ...INITIAL_AUTOBOT_CHARTER,
      id: 'autobot-4',
      statusReason: 'Stopped',
      orders: { ...DEFAULT_AUTOBOT_ORDERS, minEnergyReserve: 44 },
    });
  });

  it('resuming forgets the last steps', () => {
    const paused = autobotState(
      {},
      { mode: 'PAUSED', lastEmittedActionType: 'START_OR_ADVANCE_SCAN' }
    );
    const resumed = setMode(paused, 'ACTIVE', 'Resumed');
    expect(resumed.autobot.mode).toBe('ACTIVE');
    expect(resumed.autobot.lastEmittedActionType).toBeUndefined();
  });

  it('resuming at a scanned body marks its stop rule as reviewed', () => {
    const paused = autobotState(
      { gamePhase: 'ORBITING_BODY', selectedBodyId: 'sol:p0', scannedBodyIds: ['sol:p0'] },
      { mode: 'PAUSED' }
    );
    expect(setMode(paused, 'ACTIVE').autobot.stopAcknowledgedBodyId).toBe('sol:p0');
    expect(
      setMode(autobotState({}, { mode: 'PAUSED' }), 'ACTIVE').autobot.stopAcknowledgedBodyId
    ).toBeUndefined();
  });

  it('completing counts the finished current system', () => {
    const done = withScanned(autobotState({}, { systemsSurveyedCount: 2 }), 'sol');
    const completed = setMode(done, 'COMPLETED', 'All done');
    expect(completed.autobot).toMatchObject({
      mode: 'COMPLETED',
      systemsSurveyedCount: 3,
      visitedCharterSystemIds: ['sol'],
    });
    const unfinished = setMode(autobotState({}, { systemsSurveyedCount: 2 }), 'COMPLETED');
    expect(unfinished.autobot.systemsSurveyedCount).toBe(2);
  });

  it('still works after bankruptcy', () => {
    const broke = autobotState({
      gamePhase: 'END_GAME',
      endGameOutcome: {
        outcome: 'BANKRUPTCY',
        reason: 'BANKRUPTCY',
        headline: 'h',
        narrative: 'n',
      },
    });
    expect(setMode(broke, 'PAUSED').autobot.mode).toBe('PAUSED');
  });
});

describe('RECORD_AUTOBOT_STEP', () => {
  const record = (
    state: GameState,
    payload: Extract<GameAction, { type: 'RECORD_AUTOBOT_STEP' }>['payload']
  ): GameState => run(state, { type: 'RECORD_AUTOBOT_STEP', payload });

  it('notes the reason and the action type', () => {
    const next = record(autobotState(), {
      actionType: 'SELECT_BODY',
      target: 'sol:p0',
      reason: 'Orbiting',
    });
    expect(next.autobot).toMatchObject({
      statusReason: 'Orbiting',
      lastEmittedActionType: 'SELECT_BODY',
    });
  });

  it('a hold changes the reason only', () => {
    const before = autobotState({}, { lastEmittedActionType: 'START_OR_ADVANCE_SCAN' });
    const next = record(before, { actionType: null, reason: 'Waiting' });
    expect(next.autobot.lastEmittedActionType).toBe('START_OR_ADVANCE_SCAN');
    expect(next.autobot.statusReason).toBe('Waiting');
  });

  it('counts a hop only once the ship is really under way', () => {
    const away = autobotState({
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'sol', toNodeId: 'x', remainingSeconds: 5, energyCost: 1 },
    });
    expect(record(away, { actionType: 'ENGAGE_WARP', reason: 'Warp' }).autobot.hopsTakenCount).toBe(
      1
    );
    expect(
      record(autobotState(), { actionType: 'ENGAGE_WARP', reason: 'Warp' }).autobot.hopsTakenCount
    ).toBe(0);
  });

  it('counts a scanned body when AutoBot leaves its orbit', () => {
    const scanned = autobotState({ scannedBodyIds: ['sol:p0'] });
    const next = record(scanned, {
      actionType: 'BACK_TO_SYSTEM',
      target: 'sol:p0',
      reason: 'Leaving',
    });
    expect(next.autobot.bodiesScannedCount).toBe(1);
    const unscanned = record(autobotState(), {
      actionType: 'BACK_TO_SYSTEM',
      target: 'sol:p0',
      reason: 'Leaving',
    });
    expect(unscanned.autobot.bodiesScannedCount).toBe(0);
  });

  it('counts the current system once its duties are done, and never twice', () => {
    const done = withScanned(autobotState(), 'sol');
    const once = record(done, { actionType: 'PLOT_ROUTE_NODE', reason: 'Plotting' });
    expect(once.autobot).toMatchObject({
      systemsSurveyedCount: 1,
      visitedCharterSystemIds: ['sol'],
    });
    const twice = record(once, { actionType: 'ENGAGE_WARP', reason: 'Warp' });
    expect(twice.autobot.systemsSurveyedCount).toBe(1);
    expect(
      record(autobotState(), { actionType: 'SELECT_BODY', reason: 'x' }).autobot
        .systemsSurveyedCount
    ).toBe(0);
  });

  it('a route charter only counts its target', () => {
    const [target] = neighboursOf(autobotState(), 'sol');
    const route = withScanned(
      autobotState({}, { objective: 'ROUTE_AND_SCAN', targetSystemId: target }),
      'sol'
    );
    expect(
      record(route, { actionType: 'PLOT_ROUTE_NODE', reason: 'Plotting' }).autobot
        .systemsSurveyedCount
    ).toBe(0);
  });

  it('ignores a record that arrives after the charter stopped being active', () => {
    const paused = autobotState({}, { mode: 'PAUSED' });
    expect(record(paused, { actionType: 'SELECT_BODY', reason: 'late' })).toBe(paused);
  });
});

describe('a new run', () => {
  it('RESET_NEW_RUN ends the charter but keeps the standing orders', () => {
    const running = autobotState({}, { systemsSurveyedCount: 2 }, { minEnergyReserve: 55 });
    const next = run(running, { type: 'RESET_NEW_RUN' });
    expect(next.autobot).toEqual({
      ...INITIAL_AUTOBOT_CHARTER,
      orders: { ...DEFAULT_AUTOBOT_ORDERS, minEnergyReserve: 55 },
    });
  });

  it('a fresh game starts with an idle charter', () => {
    expect(createInitialGameState('any-seed').autobot).toBe(INITIAL_AUTOBOT_CHARTER);
  });

  it('a fresh install clears a leftover charter, an existing run keeps it', () => {
    const running = { ...autobotState({ gamePhase: 'INSTALL_GATE' }, { systemsSurveyedCount: 2 }) };
    const fresh = run(running, {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: false },
    });
    expect(fresh.autobot.mode).toBe('IDLE');
    const resumed = run(running, {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: true },
    });
    expect(resumed.autobot.systemsSurveyedCount).toBe(2);
  });
});
