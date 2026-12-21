import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BottomDrawer } from '@/components/layout/BottomDrawer';
import { ShellSubTabBar } from '@/components/layout/drawer/ShellSubTabBar';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { drivePyBot } from '@/hooks/pybotDriver';
import { isPyBotEnabled, PYBOT_FEATURE_FLAG } from '@/lib/featureFlags';
import { pybotPillView } from '@/lib/pybotView';

const SEED = 'pybot-flag-test';

function activePyBotState(): GameState {
  const started = gameReducer(createInitialGameState(SEED), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
  return {
    ...started,
    pybot: {
      ...INITIAL_PYBOT_SLICE,
      mode: 'ACTIVE',
      scriptId: 'starter-miner',
      scriptName: 'Starter Miner',
      source: 'def main():\n    return enter_market()\n',
    },
  };
}

describe('S8-6: PyBot feature flag gating (flag off vs flag on)', () => {
  it('defaults to enabled (verified) after owner G3 approval', () => {
    expect(PYBOT_FEATURE_FLAG).toBe('verified');
    expect(isPyBotEnabled(false)).toBe(true);
  });

  it('disables PyBot when overridden to wip and showWipFeatures is off, and enables when on', () => {
    expect(isPyBotEnabled(false, 'wip')).toBe(false);
    expect(isPyBotEnabled(true, 'wip')).toBe(true);
  });

  it('renders zero PyBot UI elements in Comms sub-tabs and drawer when flag is off', () => {
    const { container } = render(
      <>
        <ShellSubTabBar
          tab="comms"
          panel="chat"
          showDeveloper={false}
          showPyBot={isPyBotEnabled(false, 'wip')}
          onPanelChange={vi.fn()}
        />
        <BottomDrawer
          tabs={['cargo', 'chat', 'log', 'financials', 'loans', 'game', 'achievements']}
          drawerState="expanded"
          activeTab="chat"
          drawerData={{}}
        />
      </>
    );
    expect(screen.queryByText('PyBot')).toBeNull();
    expect(container.querySelector('[data-testid="pybot-tab"]')).toBeNull();
    expect(container.querySelector('[data-testid="pybot-status-pill"]')).toBeNull();
  });

  it('leaves gameplay unchanged when flag is off: drivePyBot dispatches nothing', () => {
    const state = activePyBotState();
    const dispatched: GameAction[] = [];
    const ran = drivePyBot(
      state,
      (action) => dispatched.push(action),
      false,
      isPyBotEnabled(false, 'wip')
    );
    expect(ran).toBe(false);
    expect(dispatched).toHaveLength(0);
  });

  it('renders PyBot sub-tab, panel, and map pill view when flag is enabled', () => {
    const state = activePyBotState();
    render(
      <>
        <ShellSubTabBar
          tab="comms"
          panel="pybot"
          showDeveloper={false}
          showPyBot={isPyBotEnabled(false)}
          onPanelChange={vi.fn()}
        />
        <BottomDrawer
          tabs={['cargo', 'chat', 'pybot', 'log', 'financials', 'loans', 'game', 'achievements']}
          drawerState="expanded"
          activeTab="pybot"
          drawerData={{
            pybot: {
              state,
              onActivate: vi.fn(),
              onDeactivate: vi.fn(),
              onPause: vi.fn(),
              onResume: vi.fn(),
              onResetMemory: vi.fn(),
            },
          }}
        />
      </>
    );
    expect(screen.getByText('PyBot')).toBeInTheDocument();
    expect(screen.getByTestId('pybot-tab')).toBeInTheDocument();
    expect(pybotPillView(state)).toMatchObject({ badge: 'RUNNING', scriptName: 'Starter Miner' });
  });
});
