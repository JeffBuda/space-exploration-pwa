import { describe, expect, it, vi } from 'vitest';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { BOOKKEEPING, autobotState } from '@/test/autobotFixtures';
import { autobotWaiting, driveAutoBot } from './autobotDriver';

type Dispatch = (action: GameAction) => void;

function setup() {
  const dispatch = vi.fn<Dispatch>();
  let stamp: number | null = null;
  const drive = (state: GameState, waiting = false): void => {
    stamp = driveAutoBot(state, dispatch, stamp, waiting);
  };
  return { dispatch, drive };
}

const types = (dispatch: ReturnType<typeof setup>['dispatch']): string[] =>
  dispatch.mock.calls.map(([action]) => action.type);

const unscanned = (overrides: Partial<GameState> = {}): GameState =>
  autobotState({ scannedSystemIds: [], ...overrides });

describe('driveAutoBot', () => {
  it('sends the planner step through dispatch: the game action, then its record', () => {
    const { dispatch, drive } = setup();
    drive(unscanned());
    expect(types(dispatch)).toEqual(['SCAN_CURRENT_SYSTEM', 'RECORD_AUTOBOT_STEP']);
  });

  it('plans once per tick, not once per call', () => {
    const { dispatch, drive } = setup();
    drive(unscanned());
    drive(unscanned({ credits: 5 }));
    drive(unscanned({ credits: 6 }));
    expect(dispatch).toHaveBeenCalledTimes(2);
    drive(unscanned({ elapsedSeconds: 1 }));
    expect(dispatch).toHaveBeenCalledTimes(4);
  });

  it('plans once even when the caller runs it twice for one tick', () => {
    const { dispatch, drive } = setup();
    drive(unscanned());
    drive(unscanned());
    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  it('sends at most one game action per tick', () => {
    const { dispatch, drive } = setup();
    for (let tick = 0; tick < 6; tick += 1) drive(unscanned({ elapsedSeconds: tick }));
    const perTick = dispatch.mock.calls
      .map(([action]) => action)
      .filter((action) => !BOOKKEEPING.has(action.type));
    expect(perTick).toHaveLength(6);
  });

  it('waits while waiting is set and goes the moment it clears, in the same tick', () => {
    const { dispatch, drive } = setup();
    drive(unscanned(), true);
    expect(dispatch).not.toHaveBeenCalled();
    drive(unscanned());
    expect(types(dispatch)).toEqual(['SCAN_CURRENT_SYSTEM', 'RECORD_AUTOBOT_STEP']);
  });

  it('waits behind a discovery card and the system menu', () => {
    const discovery = { symbol: 'Fe', atomicNumber: 26, source: 'MINING' as const };
    expect(autobotWaiting(unscanned({ systemMenuOpen: true }), false)).toBe(true);
    expect(autobotWaiting(unscanned({ lastDiscovery: discovery }), false)).toBe(true);
    expect(autobotWaiting(unscanned(), true)).toBe(true);
    expect(autobotWaiting(unscanned(), false)).toBe(false);
  });

  it.each(['IDLE', 'HOLDING', 'PAUSED', 'COMPLETED'] as const)('does nothing while %s', (mode) => {
    const { dispatch, drive } = setup();
    drive(autobotState({ scannedSystemIds: [] }, { mode }));
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('says nothing for a hold whose reason it already reported', () => {
    const { dispatch, drive } = setup();
    const waiting = autobotState(
      { gamePhase: 'SPACEPORT_MARKET' },
      { statusReason: 'Waiting for you to leave the market' }
    );
    drive(waiting);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('pauses the charter through dispatch when the game rejects the step', () => {
    const dispatch = vi.fn<Dispatch>();
    driveAutoBot(unscanned(), dispatch, null, false, (s) => s);
    expect(dispatch).toHaveBeenCalledOnce();
    expect(dispatch.mock.calls[0][0]).toMatchObject({
      type: 'SET_AUTOBOT_MODE',
      payload: { mode: 'PAUSED' },
    });
  });
});
