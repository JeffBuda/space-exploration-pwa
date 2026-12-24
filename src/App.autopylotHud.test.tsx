/**
 * AutoPylot HUD row end to end through the App shell (jsdom): Quit asks for confirmation
 * and deactivates, the help dialog's Open PyBot tab button and the StarBot
 * "autopylot edit" command both bring up the PyBot tab.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import { deepFreeze } from '@/test/deepFreeze';
import { withTutorialOff } from '@/test/tutorialFixtures';

vi.mock('@/hooks/usePersistentGame', () => ({ usePersistentGame: vi.fn() }));

import { usePersistentGame } from '@/hooks/usePersistentGame';
import { App } from '@/App';

const dispatch = vi.fn();

function renderRunningAutopylot() {
  const base = withTutorialOff(createInitialGameState('autopylot-hud-seed'));
  vi.mocked(usePersistentGame).mockReturnValue({
    state: deepFreeze({
      ...base,
      gamePhase: 'STAR_SYSTEM_HUB',
      pybot: {
        ...INITIAL_PYBOT_SLICE,
        mode: 'ACTIVE',
        scriptId: 'starter-miner',
        scriptName: 'Starter Miner',
      },
    }),
    dispatch,
    hydrated: true,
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

describe('AutoPylot HUD row in the App shell', () => {
  it('asks before quitting and deactivates AutoPylot on OK', async () => {
    dispatch.mockClear();
    renderRunningAutopylot();
    const row = screen.getByTestId('autopylot-hud-row');
    await userEvent.click(within(row).getByRole('button', { name: 'Quit AutoPylot' }));
    expect(screen.queryByText('This cannot be undone.')).not.toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'PYBOT_DEACTIVATE' });
  });

  it('opens the PyBot tab from the help dialog', async () => {
    renderRunningAutopylot();
    const row = screen.getByTestId('autopylot-hud-row');
    await userEvent.click(within(row).getByRole('button', { name: 'AutoPylot help' }));
    await userEvent.click(screen.getByRole('button', { name: 'Open PyBot tab' }));
    expect(screen.getByTestId('pybot-tab')).toBeInTheDocument();
  });

  it('opens the PyBot tab for the StarBot command "autopylot edit"', async () => {
    renderRunningAutopylot();
    const drawer = screen.getByTestId('bottom-drawer');
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Comms' }));
    await userEvent.click(within(drawer).getByRole('radio', { name: 'StarBot' }));
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Message to StarBot' }),
      'autopylot edit{Enter}'
    );
    expect(await screen.findByTestId('pybot-tab')).toBeInTheDocument();
  });
});
