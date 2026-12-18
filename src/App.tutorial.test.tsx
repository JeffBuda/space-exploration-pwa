/**
 * Tutorial mode end to end through the App shell (jsdom): a screen's help opens on arrival,
 * waits for the saved run to load, stays shut when tutorial mode is off, and OK on the
 * "I understand this screen" check dispatches the screen mark.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { deepFreeze } from '@/test/deepFreeze';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

const dispatch = vi.fn<(action: GameAction) => void>();

function renderSpaceport({
  hydrated = true,
  tutorialEnabled = true,
}: { hydrated?: boolean; tutorialEnabled?: boolean } = {}) {
  const state: GameState = {
    ...createInitialGameState('tutorial-app-seed'),
    gamePhase: 'SPACEPORT_WELCOME',
    tutorial: { enabled: tutorialEnabled, dismissedScreenIds: [] },
  };
  vi.mocked(usePersistentGame).mockReturnValue({
    state: deepFreeze(state),
    dispatch,
    hydrated,
    welcomeBack: null,
    acknowledgeWelcomeBack: vi.fn(),
    exportSave: () => '{}',
    importSave: () => false,
    getLogSnapshotSync: () => ({ entries: [], errors: [], initialSnapshot: null }),
    copyLogs: vi.fn(),
    copyError: vi.fn(),
    getDiagnosticBundle: () => '',
  });
  render(<App />);
}

describe('tutorial mode through the App shell', () => {
  beforeEach(() => {
    dispatch.mockClear();
  });

  it('opens the screen help on arrival in a run with tutorial mode on', () => {
    renderSpaceport();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('waits for the saved run to load before opening the help', () => {
    renderSpaceport({ hydrated: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stays shut when tutorial mode is off', () => {
    renderSpaceport({ tutorialEnabled: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('dispatches the screen mark when the check is ticked and OK is pressed', async () => {
    renderSpaceport();
    await userEvent.click(screen.getByRole('checkbox', { name: 'I understand this screen' }));
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'SET_TUTORIAL_SCREEN_UNDERSTOOD',
      payload: { screenId: 'spaceport-welcome', understood: true },
    });
  });
});
