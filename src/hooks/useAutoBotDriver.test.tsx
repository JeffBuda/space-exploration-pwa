import { StrictMode, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { BOOKKEEPING, autobotState } from '@/test/autobotFixtures';
import { useAutoBotDriver } from './useAutoBotDriver';

interface Props {
  readonly state: GameState;
  readonly overlayOpen?: boolean;
}

function setup(initial: Props, wrapper?: ({ children }: { children: ReactNode }) => ReactNode) {
  const dispatch = vi.fn<(action: GameAction) => void>();
  const hook = renderHook(
    ({ state, overlayOpen = false }: Props) => {
      useAutoBotDriver({ state, dispatch, overlayOpen });
    },
    { initialProps: initial, wrapper }
  );
  return { dispatch, ...hook };
}

const types = (dispatch: ReturnType<typeof setup>['dispatch']): string[] =>
  dispatch.mock.calls.map(([action]) => action.type);

const unscanned = (overrides: Partial<GameState> = {}): GameState =>
  autobotState({ scannedSystemIds: [], ...overrides });

describe('useAutoBotDriver', () => {
  it('sends the planner step through dispatch: the game action, then its record', () => {
    const { dispatch } = setup({ state: unscanned() });
    expect(types(dispatch)).toEqual(['SCAN_CURRENT_SYSTEM', 'RECORD_AUTOBOT_STEP']);
  });

  it('plans once per tick, not once per render', () => {
    const { dispatch, rerender } = setup({ state: unscanned() });
    rerender({ state: { ...unscanned(), credits: 5 } });
    rerender({ state: { ...unscanned(), credits: 6 } });
    expect(dispatch).toHaveBeenCalledTimes(2);
    rerender({ state: unscanned({ elapsedSeconds: 1 }) });
    expect(dispatch).toHaveBeenCalledTimes(4);
  });

  it('plans once even when React runs the effect twice on mount', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;
    const { dispatch } = setup({ state: unscanned() }, wrapper);
    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  it('sends at most one game action per tick', () => {
    const { dispatch, rerender } = setup({ state: unscanned() });
    for (let tick = 1; tick < 6; tick += 1)
      rerender({ state: unscanned({ elapsedSeconds: tick }) });
    const perTick = dispatch.mock.calls
      .map(([action]) => action)
      .filter((action) => !BOOKKEEPING.has(action.type));
    expect(perTick).toHaveLength(6);
  });

  it('waits while an overlay is open and goes on the moment it closes', () => {
    const { dispatch, rerender } = setup({ state: unscanned(), overlayOpen: true });
    expect(dispatch).not.toHaveBeenCalled();
    rerender({ state: unscanned(), overlayOpen: false });
    expect(types(dispatch)).toEqual(['SCAN_CURRENT_SYSTEM', 'RECORD_AUTOBOT_STEP']);
  });

  it('waits behind a discovery card and the system menu', () => {
    const discovery = { symbol: 'Fe', atomicNumber: 26, source: 'MINING' as const };
    const menu = setup({ state: unscanned({ systemMenuOpen: true }) });
    const card = setup({ state: unscanned({ lastDiscovery: discovery }) });
    expect(menu.dispatch).not.toHaveBeenCalled();
    expect(card.dispatch).not.toHaveBeenCalled();
  });

  it.each(['IDLE', 'HOLDING', 'PAUSED', 'COMPLETED'] as const)('does nothing while %s', (mode) => {
    const { dispatch } = setup({ state: autobotState({ scannedSystemIds: [] }, { mode }) });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('says nothing for a hold whose reason it already reported', () => {
    const waiting = autobotState(
      { gamePhase: 'SPACEPORT_MARKET' },
      { statusReason: 'Waiting for you to leave the market' }
    );
    const { dispatch } = setup({ state: waiting });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('pauses the charter through dispatch when the game rejects the step', () => {
    const dispatch = vi.fn<(action: GameAction) => void>();
    renderHook(() => {
      useAutoBotDriver({ state: unscanned(), dispatch, overlayOpen: false, reduce: (s) => s });
    });
    expect(dispatch).toHaveBeenCalledOnce();
    expect(dispatch.mock.calls[0][0]).toMatchObject({
      type: 'SET_AUTOBOT_MODE',
      payload: { mode: 'PAUSED' },
    });
  });
});
