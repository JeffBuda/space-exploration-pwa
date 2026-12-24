import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BottomDrawer } from '@/components/layout/BottomDrawer';
import { ShellSubTabBar } from '@/components/layout/drawer/ShellSubTabBar';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { drivePyBot } from '@/hooks/pybotDriver';
import { isControlEnabled, isDrawerTabEnabled } from '@/lib/featureFlags';
import { subTabsFor } from '@/lib/shellTabs';
import { pybotPillView } from '@/lib/pybotView';

const SEED = 'pybot-always-on-test';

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

describe('PyBot is always on (no feature flag)', () => {
  it('registers the PyBot tab and map pill as verified, with or without WIP features', () => {
    expect(isDrawerTabEnabled('pybot', false)).toBe(true);
    expect(isControlEnabled('map.pybot-pill', false)).toBe(true);
  });

  it('offers the PyBot sub-tab on Comms without any override', () => {
    expect(subTabsFor('comms', false).map((sub) => sub.panel)).toContain('pybot');
  });

  it('renders the PyBot sub-tab pill in the Comms row', () => {
    render(
      <ShellSubTabBar tab="comms" panel="chat" showDeveloper={false} onPanelChange={vi.fn()} />
    );
    expect(screen.getByText('PyBot')).toBeInTheDocument();
  });

  it('drives an active script on the shared tick path', () => {
    const dispatched: GameAction[] = [];
    const ran = drivePyBot(activePyBotState(), (action) => dispatched.push(action), false);
    expect(ran).toBe(true);
  });

  it('renders the PyBot panel and the status pill view', () => {
    const state = activePyBotState();
    render(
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
    );
    expect(screen.getByTestId('pybot-tab')).toBeInTheDocument();
    expect(pybotPillView(state)).toMatchObject({ badge: 'RUNNING', scriptName: 'Starter Miner' });
  });
});
